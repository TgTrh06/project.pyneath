# 02. API & Mô hình dữ liệu Verune

## 1. Migration hợp nhất `0001_verune_init.sql` (29 bảng)

Toàn bộ cơ sở dữ liệu PostgreSQL 17 được gộp về duy nhất `apps/api/drizzle/0001_verune_init.sql` (`idx: 0`):

- **4 bảng Lõi OJT (`modules/expenses`)**:
  - `expenses`: Khoản chi phí giao cho Vendor (`code`, `expected_subtotal_vnd`, `expected_vat_vnd`, `expected_total_vnd`, `due_date`, `status`: `assigned | processing | matched | mismatch | proposed | approved | rejected | failed`, `active_invoice_id`).
  - `expense_invoices`: Phiên bản hóa đơn (`version`, `is_active`, `storage_key`, `storage_backend`, `sha256`, `extracted_fields`, `edited_fields`, `match_status`, `mismatch_reasons`, `fraud_findings`).
  - `extraction_jobs`: Trạng thái xử lý bất đồng bộ (`queued | processing | retrying | completed | failed`, `attempts`, `max_attempts=3`, `last_error`).
  - `notifications`: Thông báo In-App & Email (`EXPENSE_ASSIGNED`, `EXTRACTION_COMPLETED`, `EXTRACTION_FAILED`, `EXPENSE_DECIDED`, `read_at`, `email_status`).
- **25 bảng Nền tảng & Nâng cao**: `organizations` (bổ sung `feature_flags jsonb DEFAULT '{}'::jsonb`), `users`, `sessions`, `user_preferences`, `vendors`, `vendor_bank_accounts`, `mst_watchlist`, `tolerance_policies`, `purchase_orders`, `po_line_items`, `goods_receipt_notes`, `grn_line_items`, `reconciliation_bundles`, `reconciliation_documents`, `invoice_line_items`, `match_results`, `clarification_threads`, `clarification_messages`, `audit_events`, và các bảng smart-upload / onboarding / showcase.

## 2. Ma trận phân quyền RBAC (`Admin ⊃ Accountant` & `Vendor`)

| Chức năng | Admin | Accountant | Vendor |
|---|:---:|:---:|:---:|
| Tạo & giao khoản chi phí | Toàn quyền | Toàn quyền | Không (403) |
| Xem danh sách chi phí | Toàn bộ tổ chức | Toàn bộ tổ chức | Chỉ khoản của `vendor_id` mình |
| Tải hóa đơn (`XML/PDF/JPG/PNG`, v1/v2...) | Có (khi chưa `approved`) | Có (khi chưa `approved`) | Có (trên khoản được giao) |
| Sửa 8 trường trích xuất & đối chiếu lại | Có | Có | Không (403) |
| Thử lại job lỗi (`retry`) | Có | Có | Không (403) |
| Đề xuất phê duyệt (`propose`) | Có | Có | Không (403) |
| Phê duyệt / Từ chối cuối (`decision`) | Có | Không (403) | Không (403) |
| Bật/tắt Feature Flags (`PATCH /features`) | Có | Không (403) | Không (403) |

## 3. 8 trường OJT trích xuất & quy tắc đối chiếu

| Trường JSON | Ý nghĩa | Quy tắc kiểm tra |
|---|---|---|
| `invoiceNumber` | Số hóa đơn | Bắt buộc có giá trị |
| `invoiceSeries` | Ký hiệu hóa đơn | Bắt buộc có giá trị |
| `issueDate` | Ngày lập hóa đơn | Bắt buộc có giá trị |
| `sellerTaxCode` | MST bên bán | So khớp với `vendors.tax_code` |
| `buyerTaxCode` | MST bên mua | Trích xuất XML/regex/LLM, so khớp `organizations.tax_code` |
| `subtotalVnd` | Tiền trước thuế | Dung sai mặc định `±2%` hoặc `±50.000đ` |
| `vatAmountVnd` | Tiền thuế GTGT | Dung sai mặc định `±2%` hoặc `±50.000đ` |
| `totalVnd` | Tổng thanh toán | Dung sai mặc định `±2%` hoặc `±50.000đ` |

## 4. OpenAPI & Endpoints chính

Tài liệu trực quan OpenAPI 3.1.0 phục vụ offline tại:
- `GET /api/docs` (HTML Explorer)
- `GET /api/docs-json` (JSON spec)

Các nhóm route chính:
- `GET /health/live`, `GET /health/ready`
- `GET /api/v1/features`, `PATCH /api/v1/features`
- `GET/POST /api/v1/expenses`, `GET/PATCH /api/v1/expenses/:id`, `GET /api/v1/expenses/vendors`
- `POST /api/v1/expenses/:id/invoices/presign`, `POST /api/v1/expenses/:id/invoices/confirm`, `POST /api/v1/expenses/:id/invoices/upload` (HTTP 202)
- `GET /api/v1/expenses/:id/invoices/:invoiceId/file`, `PATCH /api/v1/expenses/:id/invoices/:invoiceId/fields`
- `POST /api/v1/expenses/:id/jobs/:jobId/retry` (HTTP 202)
- `POST /api/v1/expenses/:id/propose`, `POST /api/v1/expenses/:id/decision`
- `GET /api/v1/notifications`, `GET /api/v1/notifications/stream` (SSE), `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`
- `GET /api/v1/reconciliation/bundles`, `GET /api/v1/reconciliation/audit-events` (lớp nâng cao)
