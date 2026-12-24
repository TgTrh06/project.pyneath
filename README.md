# Verune — Enterprise Expense & Invoice OCR Platform

Nền tảng quản lý chi phí, trích xuất hóa đơn tự động (XML Nghị định 123 / PDF / ảnh scan OCR), phát hiện gian lận **Fraud Shield** và **Sổ nhật ký kiểm toán băm SHA-256** dành riêng cho nội bộ doanh nghiệp.

---

## Tính năng cốt lõi

1. **Vận hành một doanh nghiệp thống nhất (Single-Enterprise)**:
   - Không mở đăng ký công khai (`POST /api/v1/auth/register` bị vô hiệu hóa).
   - Tự động khởi tạo doanh nghiệp và tài khoản Quản trị viên mặc định trên API startup (`EnterpriseBootstrapService`).
   - Quản trị viên quản lý toàn bộ thành viên nội bộ (`admin`, `accountant`) và tài khoản đối tác (`vendor`), cấp/thu hồi quyền, khóa/mở khóa và đặt lại mật khẩu.
2. **Quản lý chi phí & Trích xuất 8 trường hóa đơn tự động**:
   - Tạo khoản chi phí, gán cho nhà cung cấp và tự động thông báo qua in-app SSE + email.
   - Hỗ trợ nộp hóa đơn XML NĐ123/TT78, PDF, ảnh PNG/JPG với presigned S3 upload hoặc multipart fallback, theo dõi phiên bản (`v1`, `v2`, ...) và hàng đợi trích xuất bất đồng bộ có retry (tối đa 3 lần).
   - Kế toán rà soát và chỉnh sửa 8 trường trích xuất, đề xuất phê duyệt; Quản trị viên phê duyệt hoặc từ chối yêu cầu nộp lại.
3. **Fraud Shield tích hợp sẵn (Always-On)**:
   - Kiểm tra chữ ký số `<DSCKS>` trên hóa đơn XML, đối chiếu công thức thuế GTGT, xác thực checksum mã số thuế Việt Nam (mod-11), phát hiện hóa đơn trùng lặp theo SHA-256 và đối chiếu **Watchlist MST rủi ro**.
4. **Sổ nhật ký kiểm toán băm SHA-256 (Append-Only Hash Chain)**:
   - Mọi thao tác tạo/sửa/duyệt chi phí, quản trị nhà cung cấp, watchlist đều được nối chuỗi băm SHA-256 liên tiếp, hỗ trợ xác minh toàn vẹn một chạm và xuất CSV/JSON.
5. **Sandbox Dùng thử (`#demo`)**:
   - Cho phép trải nghiệm trực tiếp 4 mẫu hóa đơn (XML khớp chuẩn, PDF lệch số tiền, XML thiếu chữ ký số, ảnh scan MST rủi ro) với OCR 8 trường & Fraud Shield ngay không cần đăng nhập.

---

## Kiến trúc Monorepo

```text
project.verune/
├── apps/
│   ├── web/              # React 19 + Vite 7 + Tailwind CSS v4 (Square UI Mainline theme)
│   └── api/              # NestJS 11 + Drizzle ORM + PostgreSQL 17 + Redis/In-process Queue
├── services/
│   └── agent/            # Python 3.12 + FastAPI + XML NĐ123 Parser + PyMuPDF/Tesseract OCR + Fraud Engine
├── packages/
│   └── contracts/        # Zod v4 schemas & shared TypeScript types (@verune/contracts)
├── docs/                 # Tài liệu kiến trúc, API & hướng dẫn vận hành
└── .github/workflows/    # CI/CD thống nhất trên nhánh main + E2E thủ công
```

---

## Khởi chạy nhanh (Local Development)

### 1. Chạy toàn bộ stack bằng Docker Compose

```bash
docker compose up --build
```

- Web UI: `http://127.0.0.1:8080`
- Core API & OpenAPI Docs: `http://127.0.0.1:8081/api/docs`
- Mailpit UI (xem email thông báo cục bộ): `http://127.0.0.1:8025`
- MinIO Console: `http://127.0.0.1:9001`

Tài khoản khởi tạo mặc định (khi `DEMO_MODE=true` trong Docker Compose):
- Quản trị viên: `admin@verune.vn` / `VeruneAdmin@2026`
- Kế toán: `accountant@verune.vn` / `VeruneDemo@2026`
- Nhà cung cấp: `vendor@verune.vn` / `VeruneDemo@2026`

### 2. Chạy phát triển cục bộ không dùng Docker cho App

```bash
pnpm install
pnpm build
pnpm --filter @verune/api db:migrate
pnpm dev
```

---

## Tài liệu chi tiết

Xem mục lục tại [docs/README.md](docs/README.md):
- [Kiến trúc hệ thống](docs/01-architecture.md)
- [Đặc tả API & Mô hình dữ liệu](docs/02-api-and-data-model.md)
- [Cài đặt, biến môi trường & kịch bản demo](docs/03-setup-and-demo.md)
