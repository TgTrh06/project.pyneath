# Pyneath

> **Neuro-Symbolic Multi-Agent Productivity System** — kết hợp **Hybrid RAG + Task DAG**, **Empirical Bayes Calibration**, **Google OR-Tools CP-SAT Scheduling**, **LangGraph SSE Studio** và **Private Focus Pacts / Co-working Camp**.

Pyneath đồng bộ chu trình tập trung (*Focus Hub + Context Handover*) với lập lịch thông minh bảo toàn thói quen, giải thích từng thay đổi qua **Execution Trace** theo thời gian thực và áp dụng **AgentChangeSet** hỗ trợ *1-tap Approve / Undo* nguyên tử trên PostgreSQL.

---

## 🏛️ Platform & Architecture Overview

| Service / Package | Stack | Vai trò & Deploy Target |
| --- | --- | --- |
| **`apps/web`** | React 19, Vite, TypeScript, CSS Tokens (`Calm Botanical Precision`), Socket.IO Client | 6 không gian làm việc (Focus Hub, Projects & DAG, Time-block Planner, Habit Tracker, Agent Studio & RAG Chat, Calibration Analytics) + Co-working Camp/Pact. Deploy lên **Vercel** (hoặc Nginx qua [apps/web/Dockerfile](apps/web/Dockerfile) ở local Docker). |
| **`apps/api`** | NestJS 11 (Modular Monolith), Drizzle ORM, PostgreSQL 17 + `pgvector`, Socket.IO | Nguồn chân lý duy nhất cho Auth/Session (`PYNEATH_SESSION`), CSRF, dữ liệu người dùng, Hybrid RAG + upload tài liệu, SSE Gateway và transactional Approve/Undo. Deploy Docker qua [apps/api/Dockerfile](apps/api/Dockerfile) lên **Railway**. |
| **`services/agent-service`** | Python 3.12, FastAPI, LangGraph, Empirical Bayes Calibrator, Google OR-Tools CP-SAT | Cụm tính toán tách biệt giao tiếp qua mạng nội bộ (`X-Agent-Internal-Secret`): phân rã Task DAG, hiệu chuẩn thời lượng & năng lượng tuần hoàn, tối ưu lịch CP-SAT và vòng Critic tự sửa (`K <= 3`). Deploy Docker qua [services/agent-service/Dockerfile](services/agent-service/Dockerfile) lên **Railway Private Network**. |
| **`packages/contracts`** | Shared TypeScript + Zod | Định nghĩa schema HTTP, DAG, AgentChangeSet, SSE Event và Socket.IO dùng chung giữa `web` và `api`. |
| **External AI Gateway** | **Beeknoee API** (`https://platform.beeknoee.com/v1`, fallback OpenRouter/OpenAI & deterministic) | Cấp LLM cho Assistance (`bee/gpt-6-luna`), RAG Chat Synthesis và LangGraph Task Decomposer. |

---

## 🛠️ Requirements & Tooling

- **Node.js**: `>=22.12.0`
- **pnpm**: `10.32.1`
- **Python**: `3.12` (chỉ cần khi chạy/test `services/agent-service` ngoài Docker)
- **Docker**: Docker Desktop / Docker Engine (hỗ trợ cả DB dev lẫn full-stack Compose)

---

## 🚀 Getting Started

### Cách 1: Chạy Full-Stack qua Docker Compose (Khuyên dùng để test toàn hệ thống)

Sao chép `.env.docker.example` sang `.env` (tùy chọn điền `BEEKNOEE_API_KEY` để gọi LLM thật), sau đó chạy:

```sh
pnpm docker:up
```

Lệnh này tự động khởi tạo `postgres` (`pgvector:pg17`), chạy container `migrate` áp dụng Drizzle SQL, bật `agent-service` (`:8090` nội bộ), `api` (`:8081`) và `web` Nginx (`http://127.0.0.1:8080`). Dọn dẹp bằng `pnpm docker:down`.

### Cách 2: Chạy Dev từng service trên máy host

1. Cài phụ thuộc và bật PostgreSQL cục bộ (`127.0.0.1:5433`):
   ```sh
   pnpm install
   pnpm db:local:up
   ```
2. Sao chép `apps/api/.env.example` → `apps/api/.env`, đặt `API_DATABASE_URL`, sau đó chạy migration:
   ```sh
   pnpm --filter @pyneath/api db:migrate
   ```
3. Khởi động `services/agent-service`, `apps/api` (`:8081`) và `apps/web` (`:5173`):
   ```sh
   pnpm dev:api
   pnpm dev -- --host 127.0.0.1
   ```

Hướng dẫn đầy đủ cho Docker, Railway (`preDeployCommand` + Private Networking), Vercel và Custom Domain Cookie xem tại [Deployment Runbook](docs/08-operations/docker-railway-vercel-deploy.md).

---

## 🧪 Workspace Commands

| Command | Action |
| --- | --- |
| `pnpm dev` / `pnpm dev:api` | Chạy Web Vite dev server (`:5173`) / NestJS API (`:8081`) |
| `pnpm lint` | Kiểm tra TypeScript & quy tắc ranh giới module (`check-boundaries.cjs`) |
| `pnpm test` | Chạy toàn bộ tooling, Vitest (`web`) và API/Postgres integration tests |
| `pnpm build` | Build toàn bộ packages & apps |
| `pnpm db:local:up` / `pnpm db:local:down` | Bật/tắt PostgreSQL dev (`compose.local.yml`) |
| `pnpm docker:up` / `pnpm docker:down` | Dựng/tắt toàn bộ 5 container full-stack (`docker-compose.yml`) |

---

## 📚 Documentation Map

Mục lục tài liệu chuẩn nằm tại [`docs/`](docs/README.md):

- **[00 — Foundation](docs/00-foundation/README.md)**: [Thesis Proposal (Neuro-Symbolic)](docs/00-foundation/thesis-proposal-neuro-symbolic.md), [Product Direction](docs/00-foundation/product-direction.md), [MVP Scope](docs/00-foundation/mvp-scope.md), và [Roadmap](docs/00-foundation/roadmap.md).
- **[02 — Product](docs/02-product/README.md)**: [PRD](docs/02-product/prd.md), [Application Modules Spec](docs/02-product/application-modules-spec.md), [Core Domain Rules](docs/02-product/core-domain-rules.md).
- **[03 — Design](docs/03-design/README.md)**: [Design System (`MASTER.md`)](design-system/pyneath/MASTER.md), [Information Architecture](docs/03-design/information-architecture.md), [Marten Pose Design](docs/03-design/marten-pose-design.md).
- **[04 — Engineering](docs/04-engineering/README.md)**: [System Architecture](docs/04-engineering/system-architecture.md), [Data Model](docs/04-engineering/data-model.md), [ADRs](docs/04-engineering/adr/README.md).
- **[05 — Machine Learning](docs/05-machine-learning/README.md)**: [AI Product Spec](docs/05-machine-learning/ai-product-spec.md), [Safety Policy](docs/05-machine-learning/ai-safety-policy.md), [Prompt Registry](docs/05-machine-learning/prompt-registry.md).
- **[06 — Security & Privacy](docs/06-security-privacy/README.md)**: [Privacy by Design](docs/06-security-privacy/privacy-by-design.md) và [Data Rights & Retention](docs/06-security-privacy/data-rights-and-retention.md).
- **[07 — Evaluation](docs/07-evaluation/README.md)**: [Week 4 Benchmark Results](docs/07-evaluation/week4-benchmark-results.md), [Test Strategy](docs/07-evaluation/test-strategy.md), [Production Readiness Matrix](docs/07-evaluation/production-readiness-matrix.md).
- **[08 — Operations](docs/08-operations/README.md)**: [Docker, Railway, Vercel & Beeknoee Deploy](docs/08-operations/docker-railway-vercel-deploy.md), [CI/CD](docs/08-operations/ci-cd.md).
