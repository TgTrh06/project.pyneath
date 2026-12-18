# Pyneath: Ma Sói Dưới Tán Thông (`CHAT-39` — AI Game Master)

> **Đề tài khóa luận:** *CHAT-39 — AI Game Master: Quản trò Ma Sói trong Group Chat*  
> Kiến trúc **Neuro-Symbolic Multi-Agent** kết hợp **Deterministic Rule Engine (Python FSM)**, **LangGraph AI Game Master**, **Theory-of-Mind AI Players**, **NestJS Socket.IO Per-Seat ACL**, **PostgreSQL 17**, và giao diện **Calm Botanical Precision**.

---

## Tính năng nổi bật

- **6 Vai trò chuẩn & 0% sai luật (Deterministic FSM):** `Sói` (`werewolf`), `Tiên tri` (`seer`), `Bảo vệ` (`guard` — chặn cứu trùng 2 đêm liên tiếp), `Phù thủy` (`witch` — giới hạn 1 bình cứu + 1 bình độc), `Thợ săn` (`hunter` — bắn kéo khi tử trận), `Dân làng` (`villager`), hỗ trợ phòng 5–8 người chơi và hòa phiếu `tie_no_lynch`.
- **3 Chế độ phòng chơi:**
  - `human_ai_mix`: 1–4 người chơi thật + ToM AI Players tự lấp ghế trống (demo solo 1 chạm).
  - `human_party`: Nhóm bạn chơi realtime qua Socket.IO.
  - `ai_arena`: Đấu trường AI vs AI để Admin giám sát suy luận.
- **Tự động chuyển giao diện Đêm / Ngày:** Khi bước vào pha `night` / `day_*`, giao diện rừng thông Pyneath tự động chuyển mượt sang chế độ Tối / Sáng thông qua View Transitions API (`setPhaseThemeOverride`).
- **LangGraph AI Game Master + Thread Disentanglement:** Chồn Thông dẫn chuyện theo diễn biến, phân cụm các luồng thảo luận (`accusation`, `defense`, `claim`, `vote_shift`, `strategy`) và gắn badge trích dẫn nhảy trực tiếp tới `message_id` gốc.
- **Bảo mật ACL tuyệt đối & Chống Prompt Injection:**
  - Socket.IO Gateway tách phòng riêng theo `seat` và phe (`room:<id>:werewolf`), chỉ gửi view đã chiếu ACL cho từng socket.
  - Guardrail phát hiện & chặn `100%` (55/55) mẫu Prompt Injection Việt/Anh; `0%` rò rỉ vai trò bí mật.
  - God-View Inspector (`403` cho người đang chơi, mở khi kết thúc ván hoặc cho Admin khán giả) + Voting Graph SVG.
- **F5 / Reconnect Resume:** Toàn bộ trạng thái ván chơi, ghế, tin nhắn, phiếu bầu được lưu giao dịch trên PostgreSQL 17.
- **Đấu trường Ablation (`TournamentView`):** Chạy benchmark nhiều ván so sánh `rule_baseline` vs `single_prompt` vs `tom_multi_agent`.

---

## Cấu trúc Monorepo

```text
├── apps/
│   ├── api/                 # NestJS 11 + Drizzle ORM + PostgreSQL 17 + Socket.IO ACL Gateway
│   └── web/                 # React 19 + Vite + Tailwind v4 + Calm Botanical Shell
├── packages/
│   └── contracts/           # Zod schemas dùng chung (@pyneath/contracts)
├── services/
│   └── agent-service/       # Python 3.12 + FastAPI + Deterministic FSM + LangGraph GM + ToM AI + Tournament
├── docs/
│   ├── 00-foundation/thesis-proposal-chat39-werewolf-gm.md
│   └── 07-evaluation/chat39-benchmark-results.md
└── tests/e2e/               # Playwright E2E full-stack tests
```

---

## Chạy cục bộ (Local Development)

### 1. Biến môi trường & LLM Mode
- Hệ thống mặc định hỗ trợ **Dual Mode**:
  - `AGENT_LLM_MODE=auto` (mặc định): Dùng failover `BEEKNOEE_API_KEY` → `OPENROUTER_API_KEY` → `OPENAI_API_KEY` khi có key hợp lệ, tự động fallback về bộ sinh tiếng Việt tất định khi hết quota/lỗi mạng.
  - `AGENT_LLM_MODE=deterministic`: Chạy 100% nội bộ, tốc độ cao (<6 ms/lượt), tốn $0 token — dùng cho kiểm thử tự động & Tournament.
- Cấu hình mẫu DB trong `apps/api/.env`: `API_DATABASE_URL=postgresql://pyneath_local:pyneath_local_password@127.0.0.1:5433/pyneath_review`.

### 2. Khởi chạy từng thành phần
```powershell
# 1. Bật PostgreSQL 17 cục bộ & migrate schema
docker compose -f compose.local.yml up -d --wait postgres
node apps/api/scripts/migrate.cjs

# 2. Chạy Python Agent Service (:8090)
Set-Location services/agent-service
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8090

# 3. Chạy NestJS API (:8081) và React Web (:5173)
pnpm.cmd dev:api
pnpm.cmd dev
```

Hoặc chạy toàn bộ stack qua Docker:
```powershell
docker compose up --build -d
```

---

## Các Cổng Nghiệm Thu (Verification Gates G1–G4)

- **Gate G1 — Python Engine, ACL & Prompt-Injection Suite:**
  ```powershell
  Set-Location services\agent-service; .\.venv\Scripts\python.exe -m pytest -v
  ```
- **Gate G2 — Monorepo Static Boundaries, Build & Unit/Integration Tests:**
  ```powershell
  pnpm.cmd lint
  pnpm.cmd build
  $env:PYNEATH_TEST_DATABASE_URL='postgresql://pyneath_local:pyneath_local_password@127.0.0.1:5433/pyneath_review'
  pnpm.cmd test
  ```
- **Gate G3 — Playwright Full-Stack E2E:**
  Khởi động Postgres + `agent-service` (`:8090`) + built `api` (`:8081`), sau đó chạy:
  ```powershell
  npx.cmd playwright test tests/e2e/landing.spec.ts tests/e2e/werewolf-live.spec.ts --project=chromium-desktop
  ```
- **Gate G4 — Tài liệu & Báo cáo Thực nghiệm:**
  - [Đề cương & Kiến trúc CHAT-39](docs/00-foundation/thesis-proposal-chat39-werewolf-gm.md)
  - [Kết quả Benchmark 60 ván & 55 Prompt Injection](docs/07-evaluation/chat39-benchmark-results.md)
