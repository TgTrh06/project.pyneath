# 02 — Đa khách thuê, RBAC Maker–Checker, S3 & Nhật ký Băm SHA-256

## 1. Mô hình Đa khách thuê (Multi-Tenant Isolation)

Mọi thực thể nghiệp vụ trong PostgreSQL 17 (`0001_pyneath_reconciliation.sql`) đều gắn khóa ngoại `organization_id` trỏ về `organizations(id) ON DELETE CASCADE`:

- **Tạo tổ chức thực (`POST /api/v1/auth/register`):** Khởi tạo nguyên tử `organizations` + tài khoản `admin` đầu tiên trong một giao dịch `PostgresUnitOfWork`. Chính sách dung sai mặc định (`tolerance_policies`) được khởi tạo lười ngay lần đọc/đối chiếu đầu tiên để giữ đồ thị module sạch (không tạo phụ thuộc ngược từ `IdentityModule` sang `ReconciliationModule`).
- **Cô lập Nhà cung cấp (`vendorId`):** Người dùng vai trò `vendor` gắn chặt với `actor.organizationId` và `actor.vendorId` (liên kết qua ràng buộc SQL `users_vendor_fk DEFERRABLE INITIALLY DEFERRED`). Khi `vendor` tải lên bộ chứng từ (`POST /api/v1/reconciliation/bundles`), server **bỏ qua** mọi `vendorId` do client gửi lên và cưỡng bức `actor.vendorId`.
- **Cô lập Tổ chức Đánh giá (`is_evaluation = true`):** Luồng `/#demo` tạo tổ chức đánh giá riêng biệt qua `POST /api/v1/showcase/evaluation-org`, không bao giờ chạm vào dữ liệu sản phẩm thật của bất kỳ khách hàng nào.

---

## 2. Phân quyền RBAC & Quy trình Maker–Checker

Verune áp dụng kiểm soát truy cập 3 vai trò (`admin`, `accountant`, `vendor`). Mọi yêu cầu chưa đăng nhập trả `401 Unauthorized`; mọi truy cập trái vai trò, chéo tổ chức (`organizationId`) hoặc chéo nhà cung cấp (`vendorId`) trả `403 Forbidden`.

| Nhóm chức năng / Endpoint | `vendor` | `accountant` (Maker) | `admin` (Checker) |
|---|---|---|---|
| Nộp bộ chứng từ mới & Nộp lại `v1 → v2` (`POST /reconciliation/bundles`) | Chỉ cho `actor.vendorId` | Được phép (trong org) | Được phép (trong org) |
| Xem danh sách/chi tiết bộ chứng từ & tải tệp gốc (`/bundles`, `/documents/:id/content`) | Chỉ bộ của `actor.vendorId` | Toàn bộ org | Toàn bộ org |
| Xem tiến trình đối chiếu SSE (`/bundles/:id/stream`) | Chỉ bộ của `actor.vendorId` | Toàn bộ org | Toàn bộ org |
| Trả lời luồng giải trình (`POST /clarifications/:threadId/messages`) | Chỉ thread thuộc `actor.vendorId` | Toàn bộ org | Toàn bộ org |
| Chỉnh sửa trường OCR & tính `Field Correction Rate` (`PATCH /bundles/:id/ocr-fields`) | `403 Forbidden` | Được phép | Được phép |
| Mở luồng giải trình mới (`POST /bundles/:id/clarifications`) | `403 Forbidden` | Được phép | Được phép |
| Đề xuất phê duyệt — **Maker** (`POST /bundles/:id/propose-approval`) | `403 Forbidden` | Được phép | Được phép |
| Phê duyệt / Từ chối / Ghi đè ngoại lệ — **Checker** (`POST /bundles/:id/decision`) | `403 Forbidden` | `403 Forbidden` | Bắt buộc (lý do `≥ 5` ký tự khi `reject`/`override`) |
| Quản lý Nhà cung cấp, STK xác minh, MST Watchlist, PO, GRN, Tolerance | `403 Forbidden` | Chỉ đọc / `403` ghi | Toàn quyền CRUD |
| Quản lý Người dùng tổ chức (`/api/v1/admin/users`) | `403 Forbidden` | `403 Forbidden` | Toàn quyền trong org |
| Audit Trail, Verify Chain, Export CSV/JSON & Metrics (`/audit-events*`, `/metrics`) | `403 Forbidden` | `403 Forbidden` | Toàn quyền trong org |

### Trách nhiệm rà soát, quyết định và đo lường sửa OCR

1. **Maker (`accountant`):**
   - Xem các trường mờ trên **OCR Bounding-Box Viewer** (trường bắt buộc theo ngưỡng doanh nghiệp, gợi ý theo ngưỡng cá nhân).
   - Chỉnh sửa nội tuyến (`invoiceNumber`, `invoiceSeries`, `issueDate`, `vendorTaxCode`, `sellerBankAccount`, `subtotalVnd`, `vatAmountVnd`, `totalVnd`, và `lineItems[]`).
   - Hệ thống lưu tập khóa đã sửa không trùng lặp vào `reconciliation_bundles.edited_field_keys`, cập nhật `ocr_edited_fields_count`, và tính **`Field Correction Rate = ocr_edited_fields_count / max(1, ocr_total_fields_count)`**, đánh giá lại bằng bước riêng sau khi lưu.
   - Khi đạt điều kiện, kế toán bấm **Đề xuất phê duyệt** (`proposed_approval`, ghi `proposed_by`).
2. **Checker (`admin`):**
   - Kiểm tra đối chiếu, cảnh báo Fraud Shield và đề xuất từ Maker.
   - Thực hiện quyết định cuối (`approved` | `rejected` | `overridden`). Với `rejected` hoặc `overridden`, API bắt buộc `reason` tối thiểu `5` ký tự. Admin có toàn quyền phía công ty, kể cả trình, tự duyệt và duyệt trực tiếp khi đủ điều kiện. Xác minh căn cứ và quyết định là hai thao tác riêng; kế toán không có quyền quyết định.

---

## 3. Phiên đăng nhập, CSRF & Xác thực Bearer

- **Cookie Phiên (`PYNEATH_SESSION`):**
  - Thiết lập `httpOnly: true`, `path: '/'`.
  - Ở Production cross-site (`https://pyneath.vercel.app` → `https://api-production-f39495da.up.railway.app`): `API_COOKIE_SAME_SITE=none`, `secure: true`, `API_TRUST_PROXY=true`.
  - Ở Local HTTP (`http://127.0.0.1:5173`): `sameSite: 'lax'`, `secure: false` (`readApiConfig` từ chối `sameSite=none` nếu `API_WEB_ORIGIN` không phải `https:`).
- **Chống giả mạo yêu cầu liên trang (CSRF):**
  - Mọi yêu cầu biến đổi (`POST`, `PUT`, `PATCH`, `DELETE`) dùng Cookie bắt buộc khớp đồng thời header `Origin` (`API_WEB_ORIGIN`) và `X-XSRF-TOKEN` với `sessions.csrf_token`.
- **Bearer Token cho API / CI / Smoke Tests:**
  - `POST /api/v1/auth/login` và `POST /api/v1/auth/register` trả về `bearerToken` (64 ký tự hex, băm SHA-256 trước khi lưu vào `sessions.token_hash`).
  - `GET /api/v1/auth/session` **không bao giờ** tiết lộ `bearerToken`.
  - Khi request có header `Authorization: Bearer <64-hex-token>` hợp lệ, `IdentityGuard` xác thực principal trực tiếp và chỉ bỏ qua kiểm tra CSRF cho request dùng Bearer đó.
- **Mật khẩu & Chuẩn hóa HTTP:**
  - Giới hạn JSON body mặc định (`configure-http.ts`), `helmet()`, tắt `x-powered-by`, gắn `X-Request-ID` ngẫu nhiên trên mỗi phản hồi và chặn lộ stack trace ở `ApiErrorFilter`.
  - Giới hạn tốc độ (rate limiter) tách biệt cho nhóm `/auth/*` và nhóm public `/showcase/evaluation-org` để việc kiểm tra phiên không va chạm hạn mức khởi tạo tổ chức đánh giá.

---

## 4. Lưu trữ Đối tượng S3, Giải nén ZIP An toàn & Stream RBAC

### 4.1 S3 Storage Adapter (`document-storage.ts`)

- Sử dụng `@aws-sdk/client-s3` kết nối **Railway Storage Bucket** (Production) hoặc **MinIO** (Docker Compose cục bộ) khi cấu hình đủ `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (`S3_FORCE_PATH_STYLE=true`).
- Nếu không cấu hình S3 (ví dụ chạy test tích hợp hoặc dev tối giản), tự động fallback sang thư mục đĩa cục bộ `LOCAL_STORAGE_DIR` (mặc định `/tmp/pyneath-storage`).
- Mỗi tệp được tính mã băm `SHA-256` trước khi lưu để chống trùng lặp và phục vụ kiểm toán toàn vẹn.
- Tải xuống nhị phân qua `GET /api/v1/reconciliation/documents/:docId/content` **luôn kiểm tra RBAC** (`organizationId` + `vendorId`) trước khi đọc luồng từ S3 hoặc đĩa cục bộ.

### 4.2 Guard Upload & Giải nén ZIP (`adm-zip`)

- `multer` dùng `memoryStorage` giới hạn **`15 MB` / tệp** và tối đa **`10` tệp** mỗi lượt tải lên.
- Khi tệp là `.zip`:
  - Chặn **Path Traversal** (từ chối mọi entry chứa `..` hoặc đường dẫn tuyệt đối `/` / `\`).
  - Giới hạn tối đa **`50` entries** và tổng dung lượng giải nén tối đa **`30 MB`** (chống ZIP bomb).
  - Chỉ chấp nhận phần mở rộng hợp lệ: `.xml`, `.pdf`, `.png`, `.jpg`, `.jpeg`.
- Hỗ trợ **`autoBundle=true`** (tự gom `INV-001.xml` + `INV-001.pdf` cùng gốc tên hoặc số hóa đơn thành một bộ chứng từ) và **`parentBundleId`** để tạo phiên bản nộp lại `v1 → v2` giữ nguyên lịch sử liên kết.

---

## 5. Nhật ký Kiểm toán Chuỗi Băm SHA-256 (`audit_events`)

Mọi hành động quan trọng (tải lên chứng từ, chỉnh sửa OCR, chạy lại đối chiếu, gửi/trả lời giải trình, đề xuất phê duyệt, quyết định Checker, thay đổi Master Data) đều ghi một bản ghi bất biến vào `audit_events`.

### Bất biến Chuỗi Băm (Hash-Chain Invariant)

1. Thực thi bên trong giao dịch `PostgresUnitOfWork` với khóa dòng đầu chuỗi theo tổ chức:
   ```sql
   SELECT seq, event_hash
   FROM audit_events
   WHERE organization_id = $1
   ORDER BY seq DESC
   LIMIT 1
   FOR UPDATE;
   ```
2. Tính số thứ tự kế tiếp `seq = (last?.seq ?? 0) + 1` và `prev_hash = last?.event_hash ?? '0'.repeat(64)`.
3. Chuẩn hóa JSON theo thứ tự khóa chữ cái (`canonicalJson` với `sorted keys`):
   ```text
   event_hash = sha256(canonicalJson({
     organizationId, seq, bundleId, actorId, actorRole,
     action, targetType, targetId, payload, prevHash, createdAtIso
   }))
   ```
4. **Kiểm định toàn vẹn (`POST /api/v1/reconciliation/audit-events/verify`):**
   - Duyệt toàn bộ bản ghi của tổ chức từ `seq = 1..N`, kiểm tra liên kết `prev_hash` và tính lại `event_hash`.
   - Trả về `{ valid: boolean, checkedCount: number, brokenAtSeq: number | null, headHash: string | null }` giúp phát hiện ngay mọi sửa đổi trái phép trực tiếp trong cơ sở dữ liệu.
5. **Xuất báo cáo (`GET /api/v1/reconciliation/audit-events/export?format=csv|json`):** Hỗ trợ tải file `CSV`, `JSON` hoặc in trực tiếp trên giao diện `#admin`.
