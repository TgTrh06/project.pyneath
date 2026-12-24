# 01. Kiến trúc hệ thống Verune

## Tổng quan kiến trúc

Verune được xây dựng theo mô hình **Modular Monolith** (NestJS API) kết hợp **Python OCR & Fraud Shield Microservice** (FastAPI) và **React SPA** (Vite + Tailwind CSS v4 theo phong cách Square UI Mainline).

```text
[Browser / React SPA]
       │ HTTPS + Cookie (VERUNE_SESSION) + X-XSRF-TOKEN
       ▼
[NestJS Core API (apps/api)]
  ├── modules/identity      (Auth, Sessions, Organization Profile, Enterprise User Management)
  ├── modules/expenses      (Expenses, Invoices, Vendors, Watchlist, Audit Hash Chain, Notifications, Demo)
  └── modules/preferences   (OCR Confidence Threshold, Locale, Theme Preferences)
       │
       ├──► PostgreSQL 17 (Drizzle ORM — 11 core tables)
       ├──► S3 / MinIO / Local Storage (Presigned PUT + Multipart fallback)
       ├──► Redis Queue (or built-in in-process async worker with 3 retries)
       └──► Python Agent Service (services/agent)
              ├── NĐ123/TT78 XML Parser + <DSCKS> Digital Signature check
              ├── PyMuPDF + Tesseract OCR (vie+eng) + optional Vision-LLM fallback
              └── 8-Field Matcher + Fraud Shield Rule Engine
```

## Ranh giới kiến trúc (Enforced by CI)

- **Backend (`apps/api/scripts/check-boundaries.cjs`)**:
  - `domain/` và `application/` không được phụ thuộc trực tiếp vào framework NestJS, Drizzle ORM hay Express.
  - Mọi giao tiếp liên module phải đi qua `public-api.ts` (ports/symbols).
  - Các quyền đọc bảng chéo module được khai báo tường minh trong `apps/api/scripts/schema-access.json` và cấm tuyệt đối ghi chéo bảng chủ sở hữu khác.
- **Frontend (`apps/web/scripts/check-boundaries.cjs`)**:
  - `shared/` không được import từ `features/` hoặc `app/`.
  - `features/*` chỉ giao tiếp với nhau qua `public-api.ts`, không import ngược từ `app/`.
  - Kiểm tra không tồn tại vòng lặp import runtime (zero cycles).

## Luồng xử lý hóa đơn bất đồng bộ

1. Kế toán hoặc Quản trị viên tạo khoản chi phí (`assigned`) gắn với một nhà cung cấp đã đăng ký.
2. Nhà cung cấp (hoặc nhân sự nội bộ) tải hóa đơn XML/PDF/PNG lên (`processing`), tạo bản ghi phiên bản `v1` và đẩy job vào hàng đợi.
3. Worker gọi `services/agent` để trích xuất 8 trường dữ liệu hóa đơn (`invoiceNumber`, `invoiceSeries`, `issueDate`, `sellerTaxCode`, `buyerTaxCode`, `subtotalVnd`, `vatAmountVnd`, `totalVnd`) và chạy **Fraud Shield** (kiểm tra chữ ký số, MST mod-11, Watchlist, công thức VAT, trùng lặp SHA-256).
4. Kết quả cập nhật trạng thái khoản chi (`matched` / `mismatch` / `failed`), ghi nhận sự kiện vào **chuỗi băm SHA-256** và bắn thông báo thời gian thực qua SSE + email.
5. Kế toán có thể chỉnh sửa dữ liệu OCR (tự động đối chiếu lại) và đề xuất duyệt (`proposed`); Quản trị viên phê duyệt (`approved`, khóa chỉnh sửa) hoặc từ chối (`rejected`, cho phép nộp bản `v2`).
