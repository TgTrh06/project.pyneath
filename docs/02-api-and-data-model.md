# 02. Đặc tả API & Mô hình dữ liệu

Tài liệu tương tác OpenAPI 3.1.0 luôn sẵn sàng tại `/api/docs` (và JSON tại `/api/docs/openapi.json`).

## Danh mục Endpoint chính (`/api/v1`)

### Xác thực, Doanh nghiệp & Quản trị thành viên
- `GET /auth/session` — Đọc trạng thái phiên hiện tại và cấp mã bảo vệ `csrfToken`.
- `POST /auth/login` — Đăng nhập doanh nghiệp (HttpOnly cookie `VERUNE_SESSION` + tùy chọn `bearerToken`).
- `POST /auth/logout` — Đăng xuất và thu hồi phiên.
- `POST /auth/change-password` — Người dùng tự đổi mật khẩu của mình.
- `GET /organization`, `PATCH /organization` — Đọc & cập nhật tên pháp lý và MST doanh nghiệp (Admin).
- `GET /admin/users`, `POST /admin/users` — Danh sách và tạo mới tài khoản (`admin`, `accountant`, `vendor`).
- `PATCH /admin/users/:id`, `PATCH /admin/users/:id/role` — Khóa/mở khóa và chuyển đổi vai trò `admin ↔ accountant`.
- `POST /admin/users/:id/reset-password` — Quản trị viên đặt lại mật khẩu thành viên và thu hồi toàn bộ phiên cũ.

### Chi phí, Hóa đơn OCR & Tổng quan
- `GET /expenses/dashboard` — Tổng hợp KPI 4 chỉ số, biểu đồ nhiệt hoạt động 84 ngày và danh sách khoản chi cần xử lý.
- `GET /expenses`, `POST /expenses`, `GET /expenses/:id`, `PATCH /expenses/:id` — Quản lý vòng đời khoản chi.
- `POST /expenses/:id/invoices/presign`, `POST /expenses/:id/invoices/confirm`, `POST /expenses/:id/invoices/upload` — Nộp hóa đơn theo phiên bản.
- `GET /expenses/:id/invoices/:invoiceId/file` — Xem/tải chứng từ gốc với header MIME an toàn.
- `PATCH /expenses/:id/invoices/:invoiceId/fields` — Chỉnh sửa 8 trường trích xuất và đối chiếu lại ngay lập tức.
- `POST /expenses/:id/jobs/:jobId/retry` — Thử lại tác vụ trích xuất thất bại.
- `POST /expenses/:id/propose`, `POST /expenses/:id/decision` — Đề xuất và phê duyệt/từ chối khoản chi.

### Nhà cung cấp, Watchlist, Kiểm toán SHA-256 & Thông báo
- `GET /vendors`, `POST /vendors`, `PATCH /vendors/:id` — Danh mục nhà cung cấp.
- `GET /watchlist`, `POST /watchlist`, `DELETE /watchlist/:id` — Quản lý Watchlist MST rủi ro cho Fraud Shield.
- `GET /audit-events`, `POST /audit-events/verify`, `GET /audit-events/export?format=csv|json` — Tra cứu, xác minh chuỗi băm SHA-256 và xuất dữ liệu kiểm toán.
- `GET /notifications`, `GET /notifications/stream`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` — Thông báo thời gian thực SSE.

### Demo Sandbox (Công khai)
- `GET /demo/config` — Kiểm tra trạng thái `DEMO_MODE` và danh sách tài khoản đăng nhập nhanh (khi bật demo).
- `POST /demo/sandbox` — Khởi tạo tổ chức sandbox cô lập (giới hạn tần suất theo IP) kèm 3 tài khoản (Admin/Kế toán/NCC), 2 NCC, 1 Watchlist MST và 3 khoản chi mẫu.
- `GET /demo/samples`, `GET /demo/samples/:sampleId/download`, `POST /demo/samples/:sampleId/evaluate` — Lấy, tải về và chạy thử OCR + Fraud Shield trên 4 hóa đơn mẫu.

## Mô hình cơ sở dữ liệu (PostgreSQL 17 — 11 bảng cốt lõi)

Migration `0001` → `0003` duy trì đúng 11 bảng tối gọn:
1. `organizations` — Hồ sơ doanh nghiệp duy nhất (`id`, `name`, `tax_code`, `status`).
2. `users` — Thành viên nội bộ và tài khoản nhà cung cấp (`role`, `vendor_id`, `status`).
3. `sessions` — Phiên đăng nhập có hash SHA-256 token & CSRF token.
4. `user_preferences` — Tùy chọn giao diện, ngôn ngữ và ngưỡng tin cậy OCR cá nhân.
5. `vendors` — Danh mục nhà cung cấp và MST đối chiếu.
6. `mst_watchlist` — Danh sách MST cảnh báo rủi ro cho Fraud Shield.
7. `expenses` — Khoản chi phí, giá trị dự kiến và trạng thái duyệt.
8. `expense_invoices` — Phiên bản hóa đơn nộp lên, 8 trường trích xuất, kết quả đối chiếu và cảnh báo Fraud Shield.
9. `extraction_jobs` — Trạng thái hàng đợi trích xuất bất đồng bộ và số lần retry.
10. `notifications` — Thông báo in-app và trạng thái gửi email.
11. `audit_events` — Sổ nhật ký bất biến nối chuỗi `prev_hash → event_hash` bằng SHA-256.
