# 04 — Hướng dẫn Trải nghiệm `/#demo` & 6 Kịch bản Mẫu

## 1. Nguyên tắc Tách biệt Trang Trình diễn `/#demo`

Pyneath giữ ranh giới tuyệt đối giữa **sản phẩm B2B thực** và **không gian trình diễn đánh giá**:

- Các trang `#home`, `#register`, `#login` là sản phẩm 100% thực — **không** có nút "Demo nhanh", **không** có chế độ khách, **không** hiển thị dữ liệu giả.
- Trang `/#demo` chỉ truy cập trực tiếp qua URL `/#demo` hoặc một liên kết nhỏ ở chân trang công khai (`SiteFooter`), và **ẩn hoàn toàn sau khi người dùng đã đăng nhập** vào bất kỳ tài khoản nào.

---

## 2. Quy trình Khởi tạo Tổ chức Đánh giá Cô lập

Tại `/#demo`, người đánh giá có thể thực hiện hai thao tác độc lập:

1. **Tải về bộ tệp chứng từ thật (`.xml`, `.pdf`, `.png`, `.zip`):**
   - Mỗi kịch bản gọi `GET /api/v1/showcase/scenarios` và tải tệp trực tiếp qua `GET /api/v1/showcase/scenarios/:id/download/:filename` (sinh động từ `services/agent-service/app/reconciliation/sample_generator.py`).
2. **Khởi tạo Tổ chức Đánh giá Cô lập (`POST /api/v1/showcase/evaluation-org`):**
   - Tạo một tổ chức đánh giá mới (`is_evaluation = true`) tách biệt hoàn toàn với các tổ chức khác.
   - Tự động seed sẵn dữ liệu gốc: 3 Nhà cung cấp (`Thông Xanh`, `Phương Nam`, `Hoàng Liên`), Tài khoản ngân hàng đã xác minh, `mst_watchlist` (chứa MST rủi ro `0399999991`), `tolerance_policies`, và 4 cặp PO/GRN (`PO-2026-001`, `002`, `004`, `006` và `GRN-2026-001`, `002`, `004`, `006`).
   - Trả về 3 tài khoản với vai trò đầy đủ để đăng nhập tại `#login`:
     - **`vendor`**: Nộp chứng từ, theo dõi SSE, trả lời giải trình, nộp lại `v1 → v2`.
     - **`accountant` (Maker)**: Rà soát OCR Bounding-Box, sửa trường mờ, chạy lại 3-Way Match, gửi giải trình và đề xuất phê duyệt.
     - **`admin` (Checker)**: Phê duyệt / Từ chối / Ghi đè ngoại lệ, kiểm tra chuỗi băm SHA-256 (`Verify Chain Integrity`), xuất CSV/JSON và xem Metrics.

---

## 3. Chi tiết 6 Kịch bản Mẫu (`S1_CLEAN_MATCH` .. `S6_SEMANTIC_BUNDLED_ZIP`)

| Mã kịch bản | Tên kịch bản | Tệp tải về thật | Kết quả kỳ vọng trong hệ thống |
|---|---|---|---|
| **`S1_CLEAN_MATCH`** | Khớp 3 chiều hoàn hảo (XML NĐ123 + PDF + PO + GRN) | `INV-2026-0001.xml`<br>`INV-2026-0001.pdf`<br>`PO-2026-001.pdf`<br>`GRN-2026-001.pdf` | XML có chữ ký số `<DSCKS>` hợp lệ, VAT chuẩn, STK khớp `19034567890011`, số lượng/đơn giá khớp 100% `PO-2026-001` & `GRN-2026-001`. Trạng thái `matched` / `proposed_approval`. |
| **`S2_PRICE_QTY_MISMATCH`** | Lệch đơn giá & số lượng vượt dung sai PO/GRN | `INV-2026-0002.xml`<br>`INV-2026-0002.pdf`<br>`PO-2026-002.pdf`<br>`GRN-2026-002.pdf` | Hóa đơn đòi thanh toán `12` cuộn × `2.850.000 VNĐ`, trong khi `GRN-2026-002` chỉ nhận `10` cuộn × `2.500.000 VNĐ` (vượt ngưỡng dung sai `2%`). Trạng thái `discrepancy`; LangGraph tự soạn thư giải trình gửi nhà cung cấp để nộp lại `v2`. |
| **`S3_XML_PDF_TAMPER`** | Gian lận chỉnh sửa PDF sai lệch XML ký số gốc | `INV-2026-0003.xml`<br>`INV-2026-0003-tampered.pdf` | XML gốc có `<DSCKS>` ghi `24.200.000 VNĐ` và STK `19034567890011`, nhưng bản PDF thể hiện bị sửa thành `37.400.000 VNĐ` và STK `99998888777766`. Kích hoạt cờ **CRITICAL**: `XML_PDF_TAMPER` và `BANK_ACCOUNT_CHANGED`, chặn tự động duyệt (`fraud_flagged`). |
| **`S4_SCANNED_LOW_CONFIDENCE`** | Hóa đơn scan mờ/nghiêng cần kế toán rà soát OCR (`< 85%`) | `INV-2026-0004-scan.png`<br>`INV-2026-0004-scan.pdf` | Ảnh scan nghiêng `1.8°` và làm mờ có kiểm soát (`GaussianBlur radius=1.35`) ở vùng số tiền, khiến Tesseract `vie+eng` trả về `>= 1` vùng `< 85%` tin cậy (`needsReview=true`). Mở trên `#accountant` hiển thị khung vàng **Bounding-Box Zoom** để chỉnh sửa và cập nhật `Field Correction Rate`. |
| **`S5_BEC_RISKY_MST`** | Cảnh báo BEC đổi tài khoản & MST Watchlist / sai checksum | `INV-2026-0005-bec.xml`<br>`INV-2026-0005-bec.pdf` | MST `0399999991` sai chữ số kiểm tra Mod-11, nằm trong `mst_watchlist`, thiếu `<DSCKS>`, và đổi sang STK lạ `88887777666655`. Kích hoạt 4 cờ **CRITICAL/HIGH**: `MST_CHECKSUM_INVALID`, `MST_WATCHLIST_HIT`, `BANK_ACCOUNT_CHANGED`, `MISSING_DIGITAL_SIGNATURE`. |
| **`S6_SEMANTIC_BUNDLED_ZIP`** | Gói ZIP đa chứng từ & đối chiếu ngữ nghĩa Việt–Anh | `bundle-S6-semantic.zip` (chứa `INV-2026-0006.xml`, `INV-2026-0006.pdf`, `DN-2026-0006.pdf`, `PO-2026-006.pdf`)<br>`INV-2026-0006.xml`<br>`INV-2026-0006.pdf` | `adm-zip` giải nén an toàn 4 tệp trong ZIP (`Auto-Bundle`); hóa đơn dùng mô tả tiếng Anh (`"A4 Photocopy Paper Double A 80gsm"`, `"Laser Printer Toner Cartridge HP"`, `"Freight & Office Delivery Service"`) khớp ngữ nghĩa 3/3 dòng với `PO-2026-006` tiếng Việt qua LangGraph Semantic Matcher. |

---

## 4. Kịch bản Kiểm thử Liên Vai trò Đầu–Cuối (End-to-End Walkthrough)

1. **Bước 1 — Khởi tạo & Tải tệp (`/#demo`):**
   - Nhấn **"Khởi tạo Tổ chức Đánh giá"** → lưu lại 3 cặp Email/Mật khẩu (`vendor`, `accountant`, `admin`).
   - Tải các tệp của `S1_CLEAN_MATCH`, `S2_PRICE_QTY_MISMATCH`, `S3_XML_PDF_TAMPER`, `S4_SCANNED_LOW_CONFIDENCE`, `S5_BEC_RISKY_MST`, và `bundle-S6-semantic.zip`.
2. **Bước 2 — Nhà cung cấp nộp chứng từ (`#login` → `#vendor`):**
   - Đăng nhập tài khoản `vendor`.
   - Tải lên `bundle-S6-semantic.zip` (bật `Auto-Bundle`) và `S2_PRICE_QTY_MISMATCH`; quan sát luồng **SSE** cập nhật tiến trình trích xuất và đối chiếu theo thời gian thực.
   - Kiểm tra ranh giới: tài khoản `vendor` không thấy tab nội bộ kế toán/quản trị và chỉ xem được bộ chứng từ thuộc `vendorId` của mình.
3. **Bước 3 — Kế toán rà soát OCR & Giải trình (`#login` → `#accountant`):**
   - Đăng nhập tài khoản `accountant`.
   - Mở bộ chứng từ `S4_SCANNED_LOW_CONFIDENCE`: nhấn vào khung vàng `< 85%` trên **OCR Bounding-Box Viewer** để phóng to vùng mờ, chỉnh sửa giá trị đúng và lưu → quan sát chỉ số **`Field Correction Rate`** cập nhật và hệ thống chạy lại 3-Way Match.
   - Mở bộ `S2_PRICE_QTY_MISMATCH`: sử dụng thư giải trình do AI soạn sẵn để gửi cho nhà cung cấp; quay lại `vendor` để trả lời và nộp phiên bản **`v2`** điều chỉnh đúng đơn giá/số lượng.
   - Bấm **Đề xuất phê duyệt** (`proposed_approval`) cho bộ `S1_CLEAN_MATCH` hoặc `S6_SEMANTIC_BUNDLED_ZIP`.
4. **Bước 4 — Quản trị viên Checker & Kiểm toán Chuỗi Băm (`#login` → `#admin`):**
   - Đăng nhập tài khoản `admin`.
   - Thực hiện phê duyệt (`approved`) hoặc từ chối/ghi đè ngoại lệ (`rejected` / `overridden` kèm lý do `≥ 5` ký tự) với `S3_XML_PDF_TAMPER` / `S5_BEC_RISKY_MST`.
   - Chuyển sang tab **Audit Trail**: nhấn **"Verify Chain Integrity"** → xác nhận kết quả `valid: true`, `brokenAtSeq: null`, rồi xuất báo cáo `CSV` / `JSON`.
   - Chuyển sang tab **Metrics & Pipeline Logs** để quan sát tổng quan KPI, tỷ lệ sửa OCR và nhật ký thực thi của tác tử LangGraph.
