# Verune — Nền tảng Quản lý Chi phí Vendor, Trích xuất Hóa đơn & Phát hiện Gian lận AI

**Verune** (`project.verune`) là nền tảng quản lý chi phí nhà cung cấp (Vendor Invoice OCR) kết hợp phát hiện gian lận thanh toán tích hợp trí tuệ nhân tạo, được thiết kế theo **kiến trúc mô-đun 2 lớp độc lập**:

- **Lớp Lõi OJT (`VERUNE_FEATURES=core`)**: Quản lý chi phí vendor (`expenses`), tải hóa đơn bất đồng bộ (`Presigned PUT MinIO/S3` + fallback multipart → `HTTP 202`), hàng đợi `extraction_jobs` (Redis RESP / in-process fallback, retry 3 lần backoff), trích xuất **8 trường OJT** (bao gồm `buyerTaxCode` — MST bên mua), đối chiếu tự động `matched`/`mismatch` (±2% / ±50.000đ), thông báo kép **Email (Mailpit/Resend/SendGrid) + In-App SSE**, tài liệu **OpenAPI 3.1** tại `/api/docs`.
- **Lớp Nâng cao tùy chọn (`VERUNE_FEATURES=full`)**: Bật/tắt qua Feature Flags (env hoặc trang Cài đặt Admin) gồm **Fraud Shield** (7 luật gian lận), **Audit Hash Chain SHA-256**, **Đối chiếu 3 chiều PO/GRN** + Smart Review/Contextual Decision, và trang **Showcase `/demo`**.

## Cấu trúc mã nguồn (5 thư mục root)

```text
project.verune/
├── apps/
│   ├── api/            # NestJS 11 + Drizzle ORM (PG17) + OpenAPI /api/docs
│   └── web/            # React 19 + Vite 7 + Tailwind CSS 4
├── packages/
│   └── contracts/      # @verune/contracts (Zod v4 schemas & types dùng chung)
├── services/
│   └── agent/          # FastAPI + Python 3.12 (XML NĐ123, pdfplumber, Tesseract, Vision-LLM, LangGraph)
├── tests/              # Playwright E2E tests (playwright.config.ts + e2e/)
└── docs/               # Tài liệu dự án, Excel Tracker, Báo cáo ĐATN & Slide HTML EPU
```

## Khởi chạy nhanh bằng Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

Sau khi các container sẵn sàng:
- **Web App**: `http://localhost:5173`
- **Core API & OpenAPI Docs**: `http://localhost:8081/api/docs` (spec JSON: `/api/docs-json`)
- **Mailpit UI (Email kiểm thử local)**: `http://localhost:8025`
- **MinIO Console (S3 Object Storage)**: `http://localhost:9001`
- **Python Agent Health**: `http://localhost:8090/health`

## Phát triển cục bộ (Local Dev)

```bash
pnpm install --offline --no-frozen-lockfile
pnpm build
pnpm lint
pnpm test:tooling
pnpm --filter @verune/web test
pnpm --filter @verune/api test
```

Kiểm thử dịch vụ AI Python:

```bash
PYTHONPATH=services/agent ./services/agent/.venv/Scripts/python.exe -m pytest services/agent/tests -v
```

## Chế độ Feature Flags

| Biến môi trường / Cờ | `core` | `full` (mặc định) |
|---|---|---|
| `fraudShield` | Tắt | Bật (7 luật gian lận gắn trên `expense_invoices`) |
| `auditHashChain` | Tắt | Bật (ghi chuỗi băm SHA-256 cho thao tác chi phí) |
| `threeWayAdvanced` | Tắt | Bật nhóm menu *Đối chiếu 3 chiều (Nâng cao)* |
| `demoShowcase` | Tắt | Bật trang đánh giá `/demo` |

Xem thêm tài liệu chi tiết tại [docs/README.md](docs/README.md).
