# 01 — Kiến trúc Monorepo, OCR Hỗn hợp & Lõi Đối chiếu 3 Chiều

## 1. Kiến trúc Monorepo & Ranh giới Module

Pyneath được tổ chức thành monorepo 4 tầng rõ ràng nhằm chia sẻ hợp đồng dữ liệu nghiêm ngặt giữa frontend TypeScript, backend NestJS và dịch vụ xử lý chứng từ/AI bằng Python:

```text
+-----------------------------------------------------------------------------+
|  apps/web (React 19 + Vite 7 + Tailwind CSS v4 + Calm Botanical)            |
|  - Công khai: #home, #register, #login, #demo (ẩn sau đăng nhập)            |
|  - Vai trò:   #vendor (Nộp & Giải trình), #accountant (Workbench OCR),      |
|               #admin (Checker, Danh mục, Audit Chain, Metrics), #settings   |
+--------------------------------------+--------------------------------------+
                                       | HTTPS / Cookie + X-XSRF-TOKEN / SSE
                                       v
+-----------------------------------------------------------------------------+
|  apps/api (NestJS 11 + Drizzle ORM + PostgreSQL 17 + @aws-sdk/client-s3)   |
|  - IdentityModule  (organizations, users, sessions, RBAC, CSRF/Bearer)      |
|  - PreferencesModule (user_preferences: theme, palette, ngưỡng OCR 85%)     |
|  - ReconciliationModule (bundles, documents, 3-way match, clarifications,   |
|                          audit_events SHA-256, showcase evaluation-org)     |
+--------------------+---------------------------------+----------------------+
                     | HTTP nội bộ + X-Agent-Internal-Secret | S3 / MinIO
                     v                                       v
+-----------------------------------------+    +------------------------------+
| services/agent-service (Python 3.12)    |    | Object Storage (Railway S3   |
| - FastAPI + LangGraph StateGraph        |    | Bucket hoặc MinIO cục bộ)    |
| - lxml NĐ123 XML + <DSCKS>              |    | + fallback LOCAL_STORAGE_DIR |
| - PyMuPDF + pdfplumber + Tesseract vie  |    +------------------------------+
| - Beeknoee -> OpenRouter -> OpenAI      |
+-----------------------------------------+
```

### Quy tắc ranh giới kiến trúc (Enforced by CI)

1. **`packages/contracts` (`@pyneath/contracts`):** Định nghĩa toàn bộ lược đồ **Zod v4** (`identity.ts`, `preferences.ts`, `reconciliation.ts`, `shared.ts`). Cả `apps/api` và `apps/web` đều biên dịch `@pyneath/contracts` trước khi chạy lint/test.
2. **Backend (`apps/api/scripts/check-boundaries.cjs` & `schema-access.json`):**
   - Các tầng `domain/` và `application/` **tuyệt đối không** import `platform/`, `infrastructure/`, `presentation/`, `@nestjs/*`, `drizzle-orm`, `pg`, hay `express`.
   - Giao tiếp giữa các module chỉ đi qua `public-api.ts` (chỉ được phép export `./domain/*`, `./application/*.ports`, hoặc `@pyneath/contracts`).
   - Đồ thị phụ thuộc module là **DAG không chu trình**: `IdentityModule` không phụ thuộc `ReconciliationModule` (`users.vendor_id` dùng ràng buộc SQL `users_vendor_fk DEFERRABLE INITIALLY DEFERRED` trong `0001_pyneath_reconciliation.sql`). Mọi truy cập bảng chéo module trong `*.schema.ts` phải khai báo danh sách cột/bảng chính xác trong `apps/api/scripts/schema-access.json`.
3. **Frontend (`apps/web/scripts/check-boundaries.cjs`):**
   - `shared/` không được import `features/` hoặc `app/`; `features/` không được import `app/`; import chéo giữa các feature phải qua `public-api.ts`; cấm vòng lặp import.

---

## 2. Đường ống Trích xuất Chứng từ Hỗn hợp

Mọi tệp được tải lên sẽ đi qua `POST /internal/v1/reconciliation/extract` trên `services/agent-service` (`app/reconciliation/document_extractor.py`).

### 2.1 Phân tích XML Hóa đơn điện tử Việt Nam (`xml_parser.py`)

Hỗ trợ chuẩn **Nghị định 123/2020/NĐ-CP** và **Thông tư 78/2021/TT-BTC** với độ tin cậy tất định `1.0`:

- **Bảo vệ XXE:** Khởi tạo `lxml.etree.XMLParser(resolve_entities=False, no_network=True, huge_tree=False, recover=False)`.
- **Trường dữ liệu chuẩn NĐ123/TT78:**
  - `<TTChung>`: `SHDon` (số hóa đơn), `KHHDon` (ký hiệu), `KHMSHDon` (mẫu số), `NLap` (ngày lập), `DVTTe` (tiền tệ).
  - `<NBan>` & `<NMua>`: `Ten`, `MST`, `STKNHang` (số tài khoản ngân hàng), `TNHang`.
  - `<DSHHDVu>/<HHDVu>`: `STT`, `MHHDVu` (SKU), `THHDVu`, `DVTinh`, `SLuong`, `DGia`, `TSuat`, `ThTien`, `TThue`.
  - `<TToan>`: `TgTCThue` (tiền hàng), `TgTThue` (tiền thuế), `TgTTTBSo` (tổng thanh toán).
- **Kiểm tra Chữ ký số `<DSCKS>`:** Tìm phần tử `<DSCKS>` chứa `XMLDSig` `<Signature>`, `<SignatureValue>` và `<X509Certificate>` / `<X509SubjectName>`, gán cờ `hasDigitalSignature`, `signatureValid`, `signatureSubject`. Nếu thiếu chữ ký số trên hóa đơn XML, hệ thống phát cảnh báo `MISSING_DIGITAL_SIGNATURE`.
- **Kiểm định công thức VAT:** Kiểm tra `abs(round(subtotal * vat_rate / 100) - vat_amount) <= 2` và `abs((subtotal + vat_amount) - total) <= 2` VNĐ cùng tổng các dòng hàng.

### 2.2 PDF Vector, PDF Scan & Ảnh chụp (`document_extractor.py`)

| Định dạng đầu vào | Công cụ xử lý | Độ tin cậy & Bounding Box |
|---|---|---|
| **Vector PDF** | `PyMuPDF` (`fitz`) + `pdfplumber` | Độ tin cậy mặc định `0.95`. Trích xuất từ và tọa độ chuẩn hóa `[x, y, w, h]` theo tỷ lệ `0..1` trên kích thước trang. |
| **Scanned PDF** | `PyMuPDF` render trang ở `200 DPI` → Pillow xử lý xám/tương phản → `Tesseract` | Dùng `pytesseract.image_to_data(..., lang="vie+eng", output_type=Output.DICT)` trả về từng hộp chữ `[x, y, w, h]` và `confidence` (`0..1`). |
| **Ảnh (`.png`, `.jpg`, `.jpeg`)** | Pillow chuẩn hóa hướng/độ tương phản → `Tesseract vie+eng` | Bất kỳ vùng/trường nào có `confidence < 0.85` được đánh dấu `needsReview = true`. |

- **Xử lý tương thích Windows Dev & Linux Docker/CI:**
  - Trên **Linux Docker/CI** (`services/agent-service/Dockerfile` và `.github/workflows/ci.yml`), gói hệ thống `tesseract-ocr` và `tesseract-ocr-vie` được cài đặt đầy đủ để OCR tiếng Việt + tiếng Anh thực tế.
  - Trên **Windows dev cục bộ**, nếu không có `tesseract.exe` (`shutil.which("tesseract") is None` hoặc `TesseractNotFoundError`), `document_extractor.py` tự động chuyển sang bộ dự phòng an toàn kèm cờ cảnh báo thay vì làm sập dịch vụ.

### 2.3 Chuỗi chuẩn hóa Vision-LLM (`llm_client.py`)

Thứ tự failover cho chuẩn hóa JSON hóa đơn và đối chiếu ngữ nghĩa:

1. **Beeknoee** (`BEEKNOEE_API_KEY`, `BEEKNOEE_BASE_URL`, `BEEKNOEE_MODEL=bee/gpt-6-luna`)
2. **OpenRouter** (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL=deepseek/deepseek-v4-flash-0731`)
3. **OpenAI** (`OPENAI_API_KEY`, `OPENAI_MODEL`)
4. **Deterministic Parser** (regex/bảng song ngữ Việt–Anh — luôn chạy khi thiếu API key hoặc khi `AGENT_LLM_MODE=deterministic` trong kiểm thử CI).

---

## 3. Đồ thị LangGraph Đối chiếu Ngữ nghĩa & Triage (`graph.py`)

Khi NestJS API gọi `/internal/v1/reconciliation/evaluate` hoặc `/evaluate/stream`, tác tử LangGraph thực thi 4 bước tuần tự và phát sự kiện **SSE** (`stage`, `ocr_progress`, `match_completed`, `done`):

1. **`extract_normalize`:** Hợp nhất dữ liệu hiệu lực theo thứ tự ưu tiên: `editedFields` (kế toán đã chỉnh tay) → `ocrFields` → `xmlParsedFields`.
2. **`semantic_line_matcher`:** Ghép từng dòng hóa đơn với dòng `PO` / `GRN` bằng:
   - Khớp chính xác mã `SKU` (`0.99`), hoặc
   - Bộ chuẩn hóa từ đồng nghĩa song ngữ Việt–Anh (`BILINGUAL_SYNONYM_GROUPS`, ví dụ: `{giay, paper, a4, photocopy}`, `{hop, muc, toner, cartridge}`, `{van, chuyen, freight, delivery}`) kết hợp điểm Jaccard, Containment và độ gần đơn giá, có thể tăng cường xếp hạng bằng LLM khi bật chế độ live.
   - Sinh ra `semanticMatches[]` gồm `similarityScore`, trạng thái `matched | partial | unmatched`, và `explanationVi` giải thích bằng tiếng Việt.
3. **`three_way_and_fraud_evaluator`:** Chạy đối chiếu 3 chiều và lá chắn gian lận.
4. **`triage_and_clarification_drafter`:** Tổng hợp `aiTriageSummary` và tự động soạn `aiDraftClarification` (nêu rõ dòng hàng lệch, số tiền chênh lệch VNĐ, hoặc cảnh báo gian lận) để kế toán gửi cho nhà cung cấp chỉ với một cú nhấp.

---

## 4. Thuật toán Đối chiếu 3 Chiều & Lá chắn Gian lận (`reconciliation_engine.py`)

### 4.1 Đối chiếu 3 chiều (`PO ↔ GRN ↔ Hóa đơn`)

- So sánh từng dòng hàng và tổng giá trị theo `tolerance_policies` của tổ chức:
  - **Số lượng:** Kiểm tra `invoiceQty` không vượt quá `grnReceivedQty` và nằm trong ngưỡng `qtyTolerancePct` so với `PO`.
  - **Đơn giá:** Kiểm tra sai lệch đơn giá hóa đơn so với `PO` trong phạm vi `priceTolerancePct` (mặc định `2.000%`).
  - **Tổng tiền & Thuế:** Kiểm tra chênh lệch tổng tiền trong `amountToleranceVnd` (mặc định `50.000 VNĐ`), đồng nhất loại tiền tệ và công thức VAT.
- Phân loại `overallStatus`: `matched` | `tolerance_pass` | `mismatch` | `fraud_blocked`.

### 4.2 Lá chắn Gian lận (`FraudCode`)

| Mã cảnh báo | Mức độ | Cơ chế phát hiện |
|---|---|---|
| `XML_PDF_TAMPER` | `critical` | So sánh chéo `totalVnd`, `sellerTaxCode`, `sellerBankAccount`, `invoiceNumber`, và tổng dòng giữa `invoice_xml` và `invoice_pdf`/`invoice_image` trong cùng bộ chứng từ. |
| `MST_WATCHLIST_HIT` | `critical` / `high` | Tra cứu MST người bán trong bảng `mst_watchlist` của tổ chức. |
| `BANK_ACCOUNT_CHANGED` | `critical` | Chuẩn hóa số tài khoản (`normalize_bank_account`) và đối chiếu với danh sách tài khoản đã xác minh (`vendor_bank_accounts`) để chặn tấn công **BEC**. |
| `MST_CHECKSUM_INVALID` | `high` | Kiểm tra MST 10 chữ số hoặc `XXXXXXXXXX-XXX` bằng trọng số Mod-11: `[31, 29, 23, 19, 17, 13, 11, 7, 5, 3]`, `checkDigit = 10 - (sum % 11)`. |
| `DUPLICATE_INVOICE` | `high` | Kiểm tra trùng `(vendor_tax_code, invoice_series, invoice_number)` hoặc trùng `sha256` tệp trên các bộ chứng từ chưa bị từ chối (ngoại trừ dòng dõi `parent_bundle_id` khi nộp lại `v1 → v2`). |
| `VAT_FORMULA_MISMATCH` | `medium` / `high` | Sai lệch công thức `subtotal * vat_rate / 100` hoặc `subtotal + vat != total` vượt quá `2 VNĐ`. |
| `MISSING_DIGITAL_SIGNATURE` | `medium` / `high` | Hóa đơn XML thiếu khối chữ ký số `<DSCKS>` hoặc thiếu `<SignatureValue>` / `<X509Certificate>`. |
