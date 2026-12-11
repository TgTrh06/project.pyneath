# Hướng dẫn vận hành Docker, Railway, Vercel & Beeknoee

Tài liệu này mô tả kiến trúc triển khai tách dịch vụ của **Pyneath** gồm 4 thành phần:
1. **`apps/web` (React + Vite SPA)**: deploy trên **Vercel** (production) hoặc chạy qua **Nginx** ([apps/web/Dockerfile](../../apps/web/Dockerfile)) trong local Docker Compose.
2. **`apps/api` (NestJS Core API)**: đóng gói bởi [apps/api/Dockerfile](../../apps/api/Dockerfile) (context ở root monorepo), deploy lên **Railway** kèm [apps/api/railway.json](../../apps/api/railway.json).
3. **`services/agent-service` (Python FastAPI + LangGraph + Empirical Bayes + OR-Tools CP-SAT)**: đóng gói bởi [services/agent-service/Dockerfile](../../services/agent-service/Dockerfile) (context `services/agent-service`), deploy lên **Railway Private Network** kèm [services/agent-service/railway.json](../../services/agent-service/railway.json).
4. **PostgreSQL 17 + pgvector (`pgvector/pgvector:pg17`)**: quản lý trên Railway và migrate tự động bằng `preDeployCommand` (`node scripts/migrate.cjs`). Toàn bộ tác vụ LLM/ML gọi ra **Beeknoee API** (`https://platform.beeknoee.com/v1`).

---

## 1. Chạy Full-Stack bằng Docker ở Local

Sao chép file mẫu biến môi trường nếu muốn bật Beeknoee:

```bash
cp .env.docker.example .env
# Điền BEEKNOEE_API_KEY và API_ASSISTANCE_PROVIDER=beeknoee nếu muốn gọi LLM thật
```

Khởi động toàn bộ 5 container (`postgres`, `migrate`, `agent-service`, `api`, `web`):

```bash
pnpm docker:up
```

- Giao diện Web (Nginx proxy `/api/v1` & `/socket.io/`): `http://127.0.0.1:8080`
- Core API trực tiếp: `http://127.0.0.1:8081/health/ready`
- Postgres full-stack container bind cổng `127.0.0.1:5434` để không đụng [compose.local.yml](../../compose.local.yml) (`5433`).

Dọn dẹp khi xong:

```bash
pnpm docker:down
```

---

## 2. Triển khai Backend & Agent Compute lên Railway

Trong cùng 1 Railway Project, tạo **3 service**:

### A. PostgreSQL 17 + pgvector
- Khởi tạo template **pgvector** (`pgvector/pgvector:pg17`) hoặc Postgres của Railway có cài extension `vector` (migration `0007_rag_pgvector.sql` sẽ tự chạy `CREATE EXTENSION IF NOT EXISTS vector`).

### B. `agent-service` (Private Service — không cần Public Domain)
- **Root Directory**: `services/agent-service`
- **Config File Path**: `services/agent-service/railway.json` (tự động build từ `services/agent-service/Dockerfile`, lắng nghe `$PORT`, healthcheck `/health`).
- **Biến môi trường**:
  - `AGENT_INTERNAL_SECRET`: chuỗi ngẫu nhiên >= 16 ký tự (phải khớp với `API_AGENT_SERVICE_SECRET` của `api`).
  - `BEEKNOEE_API_KEY`: API key Beeknoee dùng cho LangGraph Task DAG Decomposer.
  - `BEEKNOEE_BASE_URL`: `https://platform.beeknoee.com/v1`
  - `BEEKNOEE_MODEL`: `bee/gpt-6-luna` (hoặc `bee-tok/claude-haiku-5-5`, hoặc đặt riêng `AGENT_LLM_MODEL`).

### C. `api` (Public Service)
- **Root Directory**: `/` (để `docker build` đọc được `pnpm-lock.yaml` và `@pyneath/contracts`).
- **Config File Path**: `apps/api/railway.json` (`dockerfilePath: apps/api/Dockerfile`, `preDeployCommand: ["node", "scripts/migrate.cjs"]`, healthcheck `/health/ready`).
- **Biến môi trường**:
  - `API_HOST`: `0.0.0.0`
  - `PORT` / `API_PORT`: Railway tự cấp `PORT`, entrypoint trong [apps/api/Dockerfile](../../apps/api/Dockerfile) tự ánh xạ `${PORT}` sang `API_PORT`.
  - `API_DATABASE_URL`: bắt buộc gán rõ `${{Postgres.DATABASE_URL}}` (để giữ nguyên chính sách cô lập biến `DATABASE_URL` cũ của `readApiConfig`).
  - `API_AGENT_SERVICE_URL`: `http://${{agent-service.RAILWAY_PRIVATE_DOMAIN}}:${{agent-service.PORT}}` (mặc định nếu cùng cổng `8090` là `http://agent-service.railway.internal:8090`).
  - `API_AGENT_SERVICE_SECRET`: trùng `AGENT_INTERNAL_SECRET` của `agent-service`.
  - `API_WEB_ORIGIN`: URL chính xác của Vercel, ví dụ `https://pyneath.vercel.app` (không có `/` cuối).
  - `API_TRUST_PROXY`: `true`
  - `API_COOKIE_SAME_SITE`: `none` (khi dùng khác domain `*.vercel.app` <-> `*.up.railway.app`).
  - `API_ASSISTANCE_PROVIDER`: `beeknoee`
  - `BEEKNOEE_API_KEY`: API key Beeknoee.
  - `BEEKNOEE_BASE_URL`: `https://platform.beeknoee.com/v1`
  - `BEEKNOEE_MODEL`: `bee/gpt-6-luna`
  - *(Tùy chọn RAG Vector 1536 chiều)*: `API_EMBEDDING_URL`, `API_EMBEDDING_MODEL` (nếu không cấu hình hoặc upstream không hỗ trợ 1536-dim, RAG tự động dùng PostgreSQL FTS).

---

## 3. Triển khai Frontend (`apps/web`) lên Vercel

Cấu hình root repository trên Vercel đã có [vercel.json](../../vercel.json) (`pnpm --filter @pyneath/web build`, output `apps/web/dist`). Chỉ cần thêm Environment Variables trong Vercel Project Settings:

- `VITE_API_URL`: `https://<api-domain>.up.railway.app/api/v1`
- `VITE_REALTIME_URL`: `https://<api-domain>.up.railway.app`

---

## 4. Nâng cấp lên Custom Domain chung (tối ưu bảo mật & Safari ITP)

Khi bạn gắn tên miền riêng (ví dụ `https://pyneath.vn` trên Vercel và `https://api.pyneath.vn` trên Railway):
1. Cập nhật `VITE_API_URL=https://api.pyneath.vn/api/v1` và `VITE_REALTIME_URL=https://api.pyneath.vn` rồi redeploy Vercel.
2. Trên service `api` của Railway, đổi 3 biến môi trường (không cần sửa code):
   - `API_WEB_ORIGIN=https://pyneath.vn`
   - `API_COOKIE_SAME_SITE=lax`
   - `API_COOKIE_DOMAIN=.pyneath.vn`
