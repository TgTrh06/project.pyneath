# 03. Cài đặt, Vận hành & Demo Sandbox

## Biến môi trường chính

Sao chép `.env.example` và `apps/api/.env.example` khi phát triển cục bộ.

| Biến môi trường | Mặc định | Mô tả |
| --- | --- | --- |
| `BOOTSTRAP_ORG_NAME` | `Công ty Cổ phần Verune Việt Nam` | Tên doanh nghiệp tự động khởi tạo khi DB trống |
| `BOOTSTRAP_ORG_TAX_CODE` | `0109998888` | Mã số thuế doanh nghiệp (dùng đối chiếu MST bên mua) |
| `BOOTSTRAP_ADMIN_EMAIL` | `admin@verune.vn` | Email Quản trị viên khởi tạo lần đầu |
| `BOOTSTRAP_ADMIN_PASSWORD` | `VeruneAdmin@2026` | Mật khẩu Quản trị viên ban đầu (nên đổi ngay trên production) |
| `DEMO_MODE` | `false` (`true` trong Docker Compose) | Khi `true`, tự động seed thêm tài khoản Kế toán/NCC, 2 nhà cung cấp, 1 MST watchlist và 3 khoản chi mẫu |
| `API_DATABASE_URL` | — | Chuỗi kết nối PostgreSQL 17 |
| `REDIS_URL` | — | URL Redis cho hàng đợi trích xuất (để trống sẽ tự dùng worker in-process) |
| `API_AGENT_SERVICE_URL` | `http://127.0.0.1:8090` | Địa chỉ dịch vụ Python OCR & Fraud Shield |

## Khởi tạo doanh nghiệp tự động (Idempotent Bootstrap)

Mỗi khi API khởi động (ngoài môi trường test), `EnterpriseBootstrapService` tự động:
1. Tái sử dụng doanh nghiệp chính nếu đã tồn tại trong bảng `organizations`, hoặc tạo mới từ `BOOTSTRAP_ORG_*`.
2. Tạo tài khoản Quản trị viên ban đầu nếu doanh nghiệp chưa có `admin`.
3. Nếu `DEMO_MODE=true`, khởi tạo thêm dữ liệu mẫu idempotent mà không ghi đè dữ liệu hiện có.

## Trải nghiệm Sandbox `#demo`

Truy cập `/#demo` (hoặc nhấn **"Trải nghiệm OCR & Fraud Shield (Demo)"** tại màn hình đăng nhập) để chạy thử trực tiếp trên 4 mẫu hóa đơn:
1. `SAMPLE_CLEAN_XML` — Hóa đơn XML NĐ123 có chữ ký số, khớp chuẩn 8/8 trường.
2. `SAMPLE_AMOUNT_MISMATCH_PDF` — Hóa đơn PDF lệch tổng tiền thanh toán so với dự kiến.
3. `SAMPLE_MISSING_SIG_XML` — Hóa đơn XML thiếu thẻ `<DSCKS>`, kích hoạt cảnh báo Fraud Shield.
4. `SAMPLE_RISKY_MST_SCAN` — Ảnh scan PNG mang MST nằm trong Watchlist rủi ro (`0312345679`).

## Quy trình CI/CD trên nhánh `main`

- Workflow `.github/workflows/ci-cd.yml` chỉ kích hoạt trên push vào `main` (hoặc chạy thủ công `workflow_dispatch`):
  1. `node-ci`: Lint, kiểm tra ranh giới kiến trúc, Build, Tooling tests, Security Audit, Web Vitest, PG17 migration `0001..0003` và API unit/integration tests.
  2. `python-ci`: Cài Tesseract (`vie+eng`) và chạy toàn bộ `pytest` cho XML Parser, OCR Extractor và Fraud Shield.
  3. `deploy`: Deploy song song `agent-service` + `api` lên Railway, đợi `/health/ready`, deploy Frontend lên Vercel production và chạy smoke test kiểm tra 4 mẫu demo, CORS và bảo mật route.
- Workflow `.github/workflows/e2e.yml`: Chạy Playwright Chromium E2E & Axe WCAG AA theo yêu cầu thủ công (`workflow_dispatch`).
