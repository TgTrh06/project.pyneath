# 03. Hướng dẫn Cài đặt & Kịch bản Demo GVHD

## 1. Biến môi trường chính (`.env.example`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VERUNE_FEATURES` | `full` | `core` (thuần OJT) hoặc `full` (bật cả 4 cờ nâng cao) |
| `API_DATABASE_URL` | — | Chuỗi kết nối PostgreSQL 17 |
| `REDIS_URL` | — | Chuỗi Redis cho hàng đợi `extraction_jobs` (thiếu → fallback in-process) |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT` | — | Endpoint MinIO/S3 nội bộ & URL public để browser Presigned PUT |
| `SMTP_HOST` / `SMTP_PORT` | `mailpit` / `1025` | Máy chủ SMTP local (Mailpit UI ở `:8025`) |
| `RESEND_API_KEY` / `SENDGRID_API_KEY` | — | Gửi email HTTPS trên môi trường Cloud (tùy chọn) |
| `API_AGENT_SERVICE_URL` | `http://127.0.0.1:8090` | Địa chỉ dịch vụ Python Agent |

## 2. Chạy toàn bộ hệ thống bằng Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

Các container khởi chạy trong stack `verune-stack`:
1. `postgres` (PostgreSQL 17)
2. `redis` (Redis 7 Alpine)
3. `minio` + `minio-init` (S3 Bucket `verune-docs`, Console `:9001`)
4. `mailpit` (SMTP `:1025`, Web UI `:8025`)
5. `migrate` (áp dụng `0001_verune_init.sql`)
6. `agent` (FastAPI Python `:8090`)
7. `api` (NestJS 11 `:8081`, OpenAPI `/api/docs`)
8. `web` (React 19 `:5173`)

## 3. Kịch bản Demo trực tiếp trước GVHD (7–10 phút)

1. **Mở đầu & Kiến trúc (1 phút)**: Giới thiệu mục tiêu *Vendor Invoice OCR* và mở `http://localhost:8081/api/docs` để xác nhận đặc tả OpenAPI 3.1.
2. **Admin/Accountant tạo chi phí & Giao Vendor (2 phút)**:
   - Đăng nhập Admin → vào mặc định `#expenses` → tạo khoản chi phí `EXP-2026-0001` (10.000.000đ + 1.000.000đ VAT = 11.000.000đ).
   - Mở Mailpit (`:8025`) kiểm tra email `EXPENSE_ASSIGNED` & chuông thông báo SSE của Vendor.
3. **Vendor tải hóa đơn & Xử lý bất đồng bộ (2 phút)**:
   - Đăng nhập Vendor → `#vendor/expenses` (xác nhận cô lập: chỉ thấy khoản được giao).
   - Tải hóa đơn XML/PDF/ảnh → API trả `HTTP 202` không treo UI → xem bảng `extraction_jobs` chuyển `queued → processing → completed` & hiện đủ **8 trường** (có `buyerTaxCode`).
4. **Sửa trường lệch, Phê duyệt & Fraud Shield (2 phút)**:
   - Đăng nhập Accountant → so sánh chứng từ gốc ↔ 8 trường → xem lý do lệch tiếng Việt → sửa lại số liệu khớp → bấm **Đề xuất phê duyệt**.
   - Đăng nhập Admin → xem cảnh báo **Fraud Shield** (nếu bật `full`) → **Từ chối** để Vendor tải `v2`, hoặc **Phê duyệt** (khóa chỉnh sửa).
5. **Chuyển chế độ `core ↔ full` (1–2 phút)**:
   - Vào **Cài đặt → Chế độ mô-đun (Feature Flags)** → bấm **Chỉ Lõi OJT (core)** → nhóm menu *Đối chiếu 3 chiều (Nâng cao)* & *Nhật ký kiểm toán* tự động ẩn đi mà lõi OJT vẫn hoạt động 100%.
