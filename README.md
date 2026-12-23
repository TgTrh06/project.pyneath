# Verune — Invoice & Document Reconciliation

*by Pyneath*

> Verune brings every document into agreement.

> **Verune** là nền tảng SaaS **Multi-Tenant B2B Smart Invoice & Document Reconciliation** dành cho doanh nghiệp Việt Nam và chuỗi cung ứng song ngữ (`vie+eng`), kết hợp **Phân tích XML NĐ123/TT78 (`<DSCKS>`)**, **OCR hỗn hợp PDF/Scan (`PyMuPDF` + `pdfplumber` + `Tesseract vie+eng`)**, **Chuỗi chuẩn hóa Vision-LLM (`Beeknoee → OpenRouter → OpenAI → deterministic`)**, **Đối chiếu 3 chiều (`PO ↔ GRN ↔ Hóa đơn`)**, **Lá chắn Gian lận BEC & MST**, **Tác tử LangGraph Đối chiếu Ngữ nghĩa**, **Quy trình Maker–Checker RBAC**, và **Nhật ký Kiểm toán Chuỗi Băm SHA-256**.

---

## Tính năng cốt lõi & Điểm nhấn kỹ thuật

- **Trích xuất chứng từ đa định dạng (Hybrid XML / Vector PDF / Scanned PDF / Ảnh):**
  - **XML Hóa đơn điện tử Việt Nam (`xml_parser.py`):** Phân tích tất định theo **Nghị định 123/2020/NĐ-CP** & **Thông tư 78/2021/TT-BTC** bằng `lxml` (tắt thực thể ngoài để chống XXE), kiểm tra chữ ký số `<DSCKS>` (`XMLDSig` `<Signature>` / `<X509Certificate>`), và kiểm định công thức thuế GTGT (sai số làm tròn `≤ 2 VNĐ`).
  - **PDF & Ảnh chụp/Scan (`document_extractor.py`):** Dùng `PyMuPDF` + `pdfplumber` cho PDF vector (độ tin cậy `0.95`) và `Tesseract OCR (vie+eng)` ở `200 DPI` cho PDF scan/ảnh, trả về tọa độ chuẩn hóa `[x, y, w, h]` và độ tin cậy `0..1`. Các vùng có độ tin cậy **`< 85%`** được gắn cờ `needsReview` và khoanh vàng trực quan trên **OCR Bounding-Box Viewer**.
  - **Chuỗi Vision-LLM dự phòng (`llm_client.py`):** `Beeknoee → OpenRouter → OpenAI → deterministic regex/table parser` (hỗ trợ ép chế độ tất định qua `AGENT_LLM_MODE=deterministic`).
- **Đối chiếu 3 chiều (`PO ↔ GRN ↔ Hóa đơn`) & Lá chắn Gian lận (`reconciliation_engine.py`):**
  - Kiểm tra số lượng thực nhận trên phiếu nhập kho (`GRN`), đơn giá & thành tiền trên đơn đặt hàng (`PO`) theo `tolerance_policies` (`priceTolerancePct`, `qtyTolerancePct`, `amountToleranceVnd`, `autoApproveMaxVnd`).
  - **Fraud & BEC/MST Shield:**
    - `XML_PDF_TAMPER`: Phát hiện chỉnh sửa tổng tiền, MST, hoặc số tài khoản trên PDF thể hiện sai lệch với XML gốc có `<DSCKS>`.
    - `DUPLICATE_INVOICE`: Chặn nộp trùng `(vendor_tax_code, invoice_series, invoice_number)` hoặc trùng `sha256` tệp gốc (vẫn hỗ trợ luồng nộp lại phiên bản `v1 → v2`).
    - `MST_CHECKSUM_INVALID` & `MST_WATCHLIST_HIT`: Kiểm tra chữ số kiểm tra Mod-11 của MST 10/13 chữ số Việt Nam và đối chiếu danh sách cảnh báo rủi ro (`mst_watchlist`).
    - `BANK_ACCOUNT_CHANGED`: Cảnh báo tấn công giả mạo email doanh nghiệp (BEC) khi số tài khoản thụ hưởng khác tài khoản đã xác minh (`vendor_bank_accounts`).
- **Tác tử LangGraph Đối chiếu Ngữ nghĩa & Phân loại (`graph.py`):**
  - Đồ thị 4 nút (`extract_normalize → semantic_line_matcher → three_way_and_fraud_evaluator → triage_and_clarification_drafter`) truyền tiến trình trực tiếp qua **SSE** (`GET /api/v1/reconciliation/bundles/:id/stream`).
  - Tự động ghép dòng hàng khác câu chữ song ngữ Việt–Anh (ví dụ `"A4 Photocopy Paper Double A 80gsm"` ↔ `"Giấy in photocopy A4 Double A 80gsm"`) kèm điểm tương đồng và giải thích tiếng Việt; tự động soạn thư yêu cầu nhà cung cấp giải trình.
- **Multi-Tenant RBAC Maker–Checker & Lưu trữ S3:**
  - Cô lập dữ liệu theo `organizationId` (và `vendorId` với vai trò nhà cung cấp):
    - **`vendor` (`#vendor`):** Tải lên hàng loạt + tự động gom bộ (`Auto-Bundle` cả tệp `.zip`), theo dõi tiến độ SSE, trả lời giải trình theo dòng hàng, nộp lại phiên bản `v1 → v2`. Bị chặn `403` khi truy cập nhà cung cấp khác hoặc thao tác nội bộ.
    - **`accountant` — Maker (`#accountant`):** Hàng đợi đối chiếu, Hybrid Workspace với **OCR Bounding-Box Viewer**, ngưỡng doanh nghiệp và gợi ý cá nhân; chỉnh sửa nội tuyến, đánh giá lại ở bước riêng và cập nhật **`Field Correction Rate`**, gửi yêu cầu giải trình & đề xuất phê duyệt (`propose-approval`).
    - **`admin` — Checker & Audit (`#admin`):** Phê duyệt / Từ chối / Ghi đè ngoại lệ (bắt buộc nhập lý do `≥ 5` ký tự khi `reject`/`override`, Admin được tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện), quản lý danh mục (Nhà cung cấp, Tài khoản ngân hàng xác minh, MST Watchlist, Chính sách dung sai, PO, GRN, Người dùng), nhật ký kiểm toán chuỗi băm **SHA-256** (`Verify Chain Integrity`, xuất `CSV`/`JSON`/bản in), và bảng chỉ số vận hành (`pipelineLogs`).
  - **S3 Object Storage (`@aws-sdk/client-s3`):** Lưu trữ nhị phân lên Railway Storage Bucket (hoặc MinIO cục bộ), tính mã băm `SHA-256`, kiểm tra RBAC trước khi stream qua `/api/v1/reconciliation/documents/:docId/content`, tự động fallback `LOCAL_STORAGE_DIR` trong môi trường dev/test.
- **Trang Trình diễn Độc lập (`/#demo`):**
  - Chỉ truy cập trực tiếp qua `/#demo` hoặc một liên kết nhỏ ở chân trang công khai (ẩn hoàn toàn sau khi đăng nhập; `#home`, `#register`, `#login` là sản phẩm B2B thực 100%, không chứa nút demo hay dữ liệu giả).
  - Cung cấp 6 kịch bản mẫu (`S1_CLEAN_MATCH` .. `S6_SEMANTIC_BUNDLED_ZIP`) với tệp `.xml`, `.pdf`, `.png`, `.zip` thật để tải về và nút khởi tạo **Tổ chức Đánh giá Cô lập** (`is_evaluation=true`) trả về 3 tài khoản (`admin`, `accountant`, `vendor`).

---

## Kiến trúc Monorepo (4 Tầng)

```text
├── apps/
│   ├── api/                 # NestJS 11 + Drizzle ORM + PostgreSQL 17 + @aws-sdk/client-s3 + adm-zip + SSE
│   └── web/                 # React 19 + Vite 7 + Tailwind CSS v4 + Calm Botanical + OCR BBox & XML/PDF Viewer
├── packages/
│   └── contracts/           # Zod v4 schemas & TypeScript contracts (@pyneath/contracts)
├── services/
│   └── agent-service/       # Python 3.12 + FastAPI + LangGraph + lxml + PyMuPDF + pdfplumber + Tesseract (vie+eng)
├── docs/                    # 5 tài liệu kỹ thuật & vận hành tiếng Việt
├── scripts/                 # Kiểm thử tải HTTP (load-core.cjs), kiểm toán bảo mật (check-audit.cjs), verify restore
├── tests/e2e/               # Playwright Chromium E2E (landing.spec.ts, reconciliation-live.spec.ts) + Axe WCAG AA
└── .github/workflows/       # CI 5 cổng (ci.yml) & CD Railway + Vercel + Smoke Test (cd.yml)
```

---

## Chạy cục bộ (Windows PowerShell 5.1)

### Cách 1: Chạy trực tiếp từng dịch vụ (Khuyến nghị khi phát triển)

```powershell
# 1. Sao chép cấu hình môi trường mẫu (tùy chọn chỉnh sửa .env nếu dùng API key LLM)
Copy-Item .env.example .env -ErrorAction SilentlyContinue

# 2. Khởi động PostgreSQL 17 (:5434) và MinIO S3 (:9000/:9001) + tạo bucket pyneath-documents
docker compose up -d --wait postgres minio; docker compose up minio-init

# 3. Cài đặt dependencies & chạy migration nền tảng (0001_pyneath_reconciliation.sql)
pnpm.cmd install --frozen-lockfile
$env:API_DATABASE_URL='postgresql://pyneath:pyneath_stack_password@127.0.0.1:5434/pyneath'
pnpm.cmd --filter @pyneath/contracts build
pnpm.cmd --filter @pyneath/api db:migrate

# 4. Khởi động Python Agent Service (:8090) — mở cửa sổ PowerShell riêng
$env:AGENT_INTERNAL_SECRET='pyneath-local-agent-secret-16c'
$env:AGENT_LLM_MODE='deterministic'
services\agent-service\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir services\agent-service --host 127.0.0.1 --port 8090

# 5. Khởi động NestJS Core API (:8081) — mở cửa sổ PowerShell riêng
$env:API_DATABASE_URL='postgresql://pyneath:pyneath_stack_password@127.0.0.1:5434/pyneath'
$env:API_AGENT_SERVICE_URL='http://127.0.0.1:8090'
$env:API_AGENT_SERVICE_SECRET='pyneath-local-agent-secret-16c'
$env:S3_ENDPOINT='http://127.0.0.1:9000'
$env:S3_REGION='auto'
$env:S3_BUCKET='pyneath-documents'
$env:S3_ACCESS_KEY_ID='pyneath_minio'
$env:S3_SECRET_ACCESS_KEY='pyneath_minio_secret'
$env:S3_FORCE_PATH_STYLE='true'
pnpm.cmd dev:api

# 6. Khởi động React Web App (:5173) — mở cửa sổ PowerShell riêng
pnpm.cmd dev
```

### Cách 2: Chạy toàn bộ ngăn xếp qua Docker Compose

```powershell
# Khởi động đầy đủ: postgres + minio + minio-init + migrate + agent-service (có Tesseract vie+eng) + api + web (:8080)
docker compose up --build -d
docker compose ps
```

---

## 5 Cổng Nghiệm Thu (Verification Gates)

1. **Gate 1 — Lint, Build, Boundary & Security Audit:**
   ```powershell
   pnpm.cmd install --frozen-lockfile; pnpm.cmd lint; pnpm.cmd build; pnpm.cmd test:tooling; pnpm.cmd audit:security
   ```
2. **Gate 2 — Python Agent, NĐ123 XML, OCR & LangGraph Tests:**
   ```powershell
   $env:AGENT_LLM_MODE='deterministic'; services\agent-service\.venv\Scripts\python.exe -m pytest services\agent-service\tests -v
   ```
3. **Gate 3 — React Web Unit Tests & Boundary Checks:**
   ```powershell
   pnpm.cmd --filter @pyneath/contracts build; pnpm.cmd --filter @pyneath/web test
   ```
4. **Gate 4 — NestJS API & PostgreSQL 17 Integration Tests (`0` skips):**
   ```powershell
   docker compose up -d --wait postgres
   $env:PYNEATH_TEST_DATABASE_URL='postgresql://pyneath:pyneath_stack_password@127.0.0.1:5434/pyneath_test?application_name=pyneath-test-suite'
   $env:API_DATABASE_URL=$env:PYNEATH_TEST_DATABASE_URL
   pnpm.cmd --filter @pyneath/contracts build; pnpm.cmd --filter @pyneath/api db:migrate; node apps/api/scripts/check-test-database.cjs; pnpm.cmd --filter @pyneath/api test
   ```
5. **Gate 5 — Live Stack Playwright Chromium E2E, Axe WCAG AA & Visual QA (`1440x900`, `1280x800`, `390x844`):**
   ```powershell
   $env:PYNEATH_E2E_LIVE='1'; $env:PYNEATH_E2E_API_URL='http://127.0.0.1:8081/api/v1'; $env:API_WEB_ORIGIN='http://127.0.0.1:4173'
   npx.cmd playwright test tests/e2e/landing.spec.ts tests/e2e/reconciliation-live.spec.ts --project=chromium-desktop
   ```

---

## Triển khai Production (Railway & Vercel — PowerShell 5.1)

```powershell
# 1. Triển khai Python Agent Service (có tesseract-ocr + tesseract-ocr-vie) lên Railway
railway.cmd up ./services/agent-service --path-as-root -s agent-service -c

# 2. Triển khai NestJS Core API lên Railway (preDeployCommand tự chạy node scripts/migrate.cjs)
railway.cmd up -s api --verbose

# 3. Triển khai React Web Frontend lên Vercel Production
vercel.cmd deploy --prod --yes
```

- **Production Web:** `https://pyneath.vercel.app`
- **Production API:** `https://api-production-f39495da.up.railway.app` (`/health/ready`, `/api/v1/showcase/scenarios`)

Xem đầy đủ bộ tài liệu kỹ thuật tại [docs/README.md](docs/README.md).

## Bắt đầu với Verune

Đăng ký hai bước tại `#register`: thông tin doanh nghiệp → tài khoản Admin (mật khẩu 12–64 ký tự). Sau đăng ký, checklist trong vùng Quản trị dẫn tới thành viên, nhà cung cấp, chính sách và hồ sơ đầu tiên. Có thể để sau và mở lại; dữ liệu tiến độ được đọc từ máy chủ. Chính sách mặc định chưa được tính là đã xem.

Logo chữ B là nhận diện chính; favicon/sidebar thu gọn dùng V từ wordmark. Repo, `@pyneath/*`, cookie, khóa tùy chọn và tài nguyên cloud giữ tên kỹ thuật hiện có. Xem [P07](docs/uiux-redesign/24-p07-verune-onboarding.md).
