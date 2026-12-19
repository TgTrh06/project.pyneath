# 03 — CI/CD, Vận hành Docker, Railway & Vercel

## 1. Quy trình CI 5 Cổng (`.github/workflows/ci.yml`)

Workflow `CI` kích hoạt khi `push` lên `main` hoặc `feat/**`, khi tạo `pull_request` vào `main`, hoặc chạy thủ công (`workflow_dispatch`). Nhóm `concurrency` (`ci-${{ github.ref }}`, `cancel-in-progress: true`) tự động hủy các lượt chạy cũ trên cùng nhánh PR để tiết kiệm tài nguyên.

| Gate | Tên Job | Thành phần & Lệnh chính |
|---|---|---|
| **Gate 1** | `lint-build-security` | Node 22 + pnpm `10.32.1`, `pnpm install --frozen-lockfile`, `pnpm lint` (bao gồm `check-boundaries.cjs`), `pnpm build`, `pnpm test:tooling`, `pnpm audit:security` |
| **Gate 2** | `agent-ocr-tests` | Python `3.12`, cài đặt `tesseract-ocr` + `tesseract-ocr-vie`, kiểm tra `tesseract --list-langs`, chạy `pytest services/agent-service/tests -v` (`AGENT_LLM_MODE=deterministic`) |
| **Gate 3** | `web-unit-tests` | Node 22 + pnpm `10.32.1`, biên dịch `@pyneath/contracts`, chạy `pnpm --filter @pyneath/web test` (Vitest + kiểm tra ranh giới frontend) |
| **Gate 4** | `api-postgres-tests` | Dịch vụ `pgvector/pgvector:pg17` (có `pg_isready` healthcheck), `db:migrate` (`0001_pyneath_reconciliation.sql`), `node apps/api/scripts/check-test-database.cjs`, `pnpm --filter @pyneath/api test` (0 skip) |
| **Gate 5** | `e2e-live-stack` | Phụ thuộc Gate 1–4; khởi động PG17 + `agent-service` (`:8090` có Tesseract `vie+eng`) + `api` (`:8081`) + Vite Web (`:4173`), chạy `PYNEATH_E2E_LIVE=1` Playwright Chromium (`landing.spec.ts`, `reconciliation-live.spec.ts`) + Axe WCAG AA; tải lên artifact `.openai/playwright-report` & logs khi lỗi |

---

## 2. Quy trình CD Tự động (`.github/workflows/cd.yml`)

Workflow `CD` tự động chạy khi `CI` hoàn thành với kết quả `success` trên nhánh `main` (`workflow_run`), hoặc khi kích hoạt thủ công (`workflow_dispatch`).

1. **`deploy-railway`:**
   - Triển khai `agent-service`: `railway up ./services/agent-service --path-as-root -s agent-service -e production -c`
   - Triển khai `api`: `railway up -s api -e production -c` (`apps/api/railway.json` cấu hình `preDeployCommand: ["node scripts/migrate.cjs"]` và healthcheck `/health/ready`).
   - Yêu cầu GitHub Secret: `RAILWAY_TOKEN` (tùy chọn `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT`).
2. **`deploy-vercel`:**
   - Triển khai `apps/web` lên Vercel Production (`vercel deploy --prod --yes`).
   - Yêu cầu GitHub Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
3. **`production-smoke`:**
   - Kiểm tra `https://pyneath.vercel.app` trả HTTP `200`.
   - Kiểm tra `https://api-production-f39495da.up.railway.app/health/ready` trả `{"status":"UP",...}`.
   - Kiểm tra `GET /api/v1/showcase/scenarios` trả đủ 6 kịch bản `S1_CLEAN_MATCH` .. `S6_SEMANTIC_BUNDLED_ZIP`.
   - Kiểm tra bảo vệ RBAC chưa xác thực (`GET /reconciliation/bundles`, `GET /reconciliation/audit-events`, `POST /reconciliation/audit-events/verify`) trả `401`/`403`.

---

## 3. Ngăn xếp Docker Compose (`docker-compose.yml`)

File `docker-compose.yml` hợp nhất toàn bộ dịch vụ phát triển/đánh giá cục bộ trong một lệnh duy nhất:

| Dịch vụ | Image / Build | Cổng Host | Vai trò |
|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg17` | `127.0.0.1:5434` | Cơ sở dữ liệu PostgreSQL 17 |
| `minio` | `minio/minio:latest` | `127.0.0.1:9000` (API), `:9001` (Console) | Kho lưu trữ S3 cục bộ |
| `minio-init` | `minio/mc:latest` | — | Tự động tạo bucket `pyneath-documents` |
| `migrate` | `apps/api/Dockerfile` | — | Chạy one-shot `node scripts/migrate.cjs` |
| `agent-service` | `services/agent-service/Dockerfile` | nội bộ `:8090` | FastAPI + LangGraph + `tesseract-ocr` (`vie+eng`) |
| `api` | `apps/api/Dockerfile` | `127.0.0.1:8081` | NestJS Core API (`/tmp/pyneath-storage` fallback thuộc quyền `node:node`) |
| `web` | `apps/web/Dockerfile` | `127.0.0.1:8080` | Nginx phục vụ React build & proxy `/api/v1` |

---

## 4. Vận hành Hạ tầng Railway & Vercel

### 4.1 Cấp phát Railway Storage Bucket & Reset Schema Nền tảng

1. **Tạo S3 Storage Bucket trên Railway:**
   - Tạo Bucket mới qua Railway MCP (`create-bucket`) hoặc Railway Dashboard, lấy thông tin đăng nhập (`get-bucket-credentials`), sau đó gán các biến sau lên dịch vụ `api` (`set-variables`):
     - `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE=true`.
2. **Reset Schema Postgres Production trước lần đầu áp dụng `0001_pyneath_reconciliation.sql`:**
   - Để tránh xung đột bảng lịch sử cũ `drizzle.__drizzle_migrations`, reset cả hai schema `drizzle` và `public` trước khi chạy `migrate.cjs`:
     ```sql
     DROP SCHEMA IF EXISTS drizzle CASCADE;
     DROP SCHEMA public CASCADE;
     CREATE SCHEMA public;
     ```
3. **Biến môi trường bắt buộc giữa Vercel & Railway:**
   - Trên **Vercel (`pyneath`)**: `VITE_API_URL=https://api-production-f39495da.up.railway.app/api/v1` (để trình duyệt và link tải tệp `#demo` gọi thẳng tới Railway API).
   - Trên **Railway `api`**:
     - `API_WEB_ORIGIN=https://pyneath.vercel.app`
     - `API_TRUST_PROXY=true`
     - `API_COOKIE_SAME_SITE=none`
     - `API_AGENT_SERVICE_URL=http://agent-service.railway.internal:8090` (hoặc URL nội bộ Railway của `agent-service`)
     - `API_AGENT_SERVICE_SECRET` khớp với `AGENT_INTERNAL_SECRET` trên `agent-service`.

### 4.2 Khắc phục sự cố Tesseract trên Windows vs Linux

- Máy trạm Windows phát triển không bắt buộc cài `tesseract.exe`. Khi thiếu `tesseract`, `agent-service` vẫn khởi động bình thường và chuyển sang chế độ fallback có gắn cảnh báo.
- Khi cần kiểm thử OCR Tesseract thực tế trên ảnh mờ tiếng Việt (kịch bản `S4_SCANNED_LOW_CONFIDENCE`), chạy qua Docker Compose (`agent-service`), WSL2, hoặc CI Gate 2/Gate 5 trên Ubuntu với `tesseract-ocr` + `tesseract-ocr-vie`.

---

## 5. Giám sát, Healthcheck, Logs & Kiểm thử Tải

- **Health Endpoints:**
  - Core API Liveness: `GET /health/live`
  - Core API Readiness (kiểm tra kết nối PostgreSQL): `GET /health/ready` → `200 {"status":"UP","service":"core-api","checks":{"database":"UP"}}`
  - Agent Service Health: `GET /health` → trả trạng thái `tesseractAvailable`, `tesseractLanguages` (`["eng","osd","vie"]`), `llmMode`, `llmLiveConfigured`.
- **Dashboard Chỉ số & Pipeline Logs (`#admin`):**
  - `GET /api/v1/reconciliation/metrics` cung cấp tổng số bộ chứng từ theo trạng thái, tỷ lệ tự động khớp, `fieldCorrectionRate` trung bình, số cảnh báo gian lận và nhật ký cấu trúc `pipelineLogs` trích từ `match_results.pipeline_trace`.
- **Kiểm thử tải & Phục hồi DB:**
  ```powershell
  # Kiểm thử tải HTTP với đường dẫn /api/v1/reconciliation/bundles & /api/v1/me/preferences
  pnpm.cmd test:load:core

  # Xác minh quy trình sao lưu & phục hồi cơ sở dữ liệu
  pnpm.cmd test:restore
  ```
