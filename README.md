# VIN-02: Pyneath Socratic Studio

> **Đề tài khóa luận (VIN-02):** *Xây dựng hệ thống Gia sư Socratic Neuro-Symbolic cho Toán học Đại cương và Suy luận nhiều bước*  
> Kết hợp **LangGraph 3-Agent + ReAct (4 tools)**, **SymPy Symbolic Guardrail (0% rò rỉ đáp án)**, **Corbett–Anderson BKT tất định**, **Knowledge Graph 18 khái niệm (Neo4j / in-memory fallback)**, **NestJS 11 + PostgreSQL 17 + SSE/Socket.IO**, và **React 19 + KaTeX Calm Botanical Studio**.

---

## Kiến trúc & Điểm nhấn kỹ thuật

- **Zero-Leak Invariant (Không rò rỉ đáp án):**
  - Toàn bộ student-facing DTO (`StudentProblemView`, `/api/v1/socratic/*`, Socket.IO `/socratic`) bị tước hoàn toàn `canonicalAnswer` và `solutionSteps` ở tầng API server-side.
  - Guardrail 2 lớp (`services/agent-service/app/socratic/guardrails.py`): (1) Tường lửa Prompt-Injection song ngữ Việt/Anh; (2) Bộ kiểm chứng tương đương đại số/số học **SymPy** + quy tắc **Earned Confirmation** (chỉ xác nhận đúng khi sinh viên tự đưa ra đáp án tương đương toán học) + vòng viết lại tối đa 2 lần và fallback tất định an toàn 100%.
- **Deterministic Pedagogy & Bayesian Knowledge Tracing (BKT):**
  - Tham số Corbett–Anderson 4 thành phần $(P(L_0), P(T), P(G), P(S))$ với $P(G)+P(S) < 1$ và **Hint-Discounted Transition** theo 4 tầng ZPD (`L1: 1.0`, `L2: 0.75`, `L3: 0.50`, `L4: 0.35`), tính toán hoàn toàn tất định trong Python (`bkt.py`) kèm `BktMathTrace` minh bạch từng bước cho giao diện.
- **Knowledge Graph 18 khái niệm (4 tầng DAG) & Prerequisite Detour:**
  - Đồ thị DAG 18 khái niệm từ Đại số nền tảng đến Giải tích, Đại số tuyến tính, Xác suất và Chứng minh quy nạp; hỗ trợ Neo4j Cypher (`NEO4J_URI`) hoặc fallback in-memory tự động. Tự động đề xuất *Detour* ôn tập khái niệm tiên quyết khi $P(L) < 0.70$.
- **Phân loại lỗi sai Eedi (`EEDI-01` .. `EEDI-18+`):**
  - Phát hiện lỗi sai nhận thức song ngữ Việt/Anh kết hợp đối chiếu cấu trúc biểu thức SymPy.
- **Giao diện 4 phân hệ:**
  - **Landing (`#home`):** Giới thiệu 3 trụ cột + Socratic Live Preview + 2 nút Demo 1 chạm (`Demo Sinh viên`, `Demo Giảng viên`).
  - **Socratic Studio (`#studio`):** Không gian chia đôi 60/40 gồm hội thoại KaTeX streaming (4 giai đoạn SSE), thanh công thức toán nhanh + xem trước KaTeX trực tiếp, và đồ thị KG DAG 4 tầng + BKT Math Inspector.
  - **Instructor Dashboard (`#instructor`):** Ma trận Heatmap thành thạo lớp học, Thống kê lỗi sai Eedi, Nhật ký kiểm duyệt Guardrail, Quản lý CRUD bài toán & Ghi chú HITL.
  - **Benchmark Lab (`#benchmarks`):** Chạy đánh giá `offline` / `live` trên 3 bộ chuẩn (`eedi_misconceptions`, `gsm8k_adversarial`, `bkt_sequences`) và xuất báo cáo JSON / Markdown.

---

## Cấu trúc Monorepo

```text
├── apps/
│   ├── api/                 # NestJS 11 + Drizzle ORM + PostgreSQL 17 + SSE & Socket.IO /socratic
│   └── web/                 # React 19 + Vite 7 + Tailwind CSS v4 + KaTeX
├── packages/
│   └── contracts/           # Zod v4 schemas & TypeScript contracts (@pyneath/contracts)
├── services/
│   └── agent-service/       # Python 3.12 + FastAPI + LangGraph + SymPy + BKT + KG + Benchmarks
├── docs/                    # 5 tài liệu khóa luận & nghiệm thu VIN-02
├── scripts/                 # Công cụ tải, kiểm toán bảo mật & xác minh restore DB
└── tests/e2e/               # Playwright E2E + kiểm tra Axe WCAG AA
```

---

## Chạy cục bộ (Windows PowerShell 5.1)

```powershell
# 1. Khởi động PostgreSQL 17 cục bộ (tùy chọn thêm --profile neo4j nếu muốn dùng Neo4j)
docker compose -f compose.local.yml up -d --wait postgres
pnpm.cmd --filter @pyneath/api db:migrate

# 2. Khởi động Python Agent Service (:8090)
$env:AGENT_INTERNAL_SECRET='pyneath-local-agent-secret'
services\agent-service\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir services\agent-service --host 127.0.0.1 --port 8090

# 3. Khởi động NestJS API (:8081) và React Web (:5173)
pnpm.cmd dev:api
pnpm.cmd dev
```

---

## 5 Cổng Nghiệm Thu (Verification Gates)

1. **Gate 1 — Root lint, build & tooling:**
   ```powershell
   pnpm.cmd lint; pnpm.cmd build; pnpm.cmd test:tooling
   ```
2. **Gate 2 — Python Socratic Agent Service:**
   ```powershell
   services\agent-service\.venv\Scripts\python.exe -m pytest services\agent-service\tests -v
   ```
3. **Gate 3 — Web unit tests:**
   ```powershell
   pnpm.cmd --filter @pyneath/web test
   ```
4. **Gate 4 — API unit & PostgreSQL 17 integration tests:**
   ```powershell
   $env:PYNEATH_TEST_DATABASE_URL='postgresql://pyneath_local:pyneath_local_password@127.0.0.1:5433/pyneath_review'; pnpm.cmd --filter @pyneath/api test
   ```
5. **Gate 5 — Playwright Chromium E2E & WCAG AA:**
   ```powershell
   pnpm.cmd test:e2e --project=chromium-desktop
   ```

Xem chi tiết tài liệu tại [docs/README.md](docs/README.md).
