# VIN-02: Pyneath — Huấn luyện viên Cờ Vua Chiến thuật Socratic

> **Đề tài khóa luận (VIN-02):** *Xây dựng hệ thống Huấn luyện viên Cờ Vua Chiến thuật Socratic Neuro-Symbolic (`Pyneath`)*  
> Kết hợp **bàn cờ 16-bit Pixel Art SVG (`chess.js` + `python-chess`)**, **động cơ chiến thuật Alpha-Beta + Quiescence + PST (`600 / 1000 / 1400` Elo)**, **LangGraph 3-Agent Coach (`Beeknoee -> OpenRouter -> OpenAI`)**, **Guardrail 2 lớp (`python-chess` Move-Spoiler Detector + Firewall NFKC/Homoglyph, 0% rò rỉ nước đi)**, **Corbett–Anderson BKT tất định + Hint Discount (`L1..L4`)**, **Knowledge Graph 16 kỹ năng cờ vua (4 chương DAG)**, **NestJS 11 + PostgreSQL 17 + SSE/Socket.IO `/chess`**, và **React 19 Calm Botanical Studio**.

---

## Kiến trúc & Điểm nhấn kỹ thuật

- **Bàn cờ 16-bit Pixel Art SVG & Tương tác Cờ vua (`apps/web`, `chess.js`):**
  - Bộ quân cờ pixel 16-bit thủ công (`PixelChessPieces.tsx`, `shapeRendering="crispEdges"`) và bàn cờ `PixelChessBoard.tsx` tỷ lệ vuông `1:1` hỗ trợ click-to-move, kéo-thả (drag-and-drop), chấm gợi ý nước hợp lệ, chọn quân phong cấp, xoay bàn cờ, hoạt ảnh phản đòn **Refutation Preview** (~1.1 giây chiếu nước đáp trả của đối thủ rồi trả lại thế cờ trước khi đi sai), và đồng bộ qua cả 5 giao diện Calm Botanical (`pine`, `coastal`, `cedar`, `slate`, `berry`).
- **Động cơ Chiến thuật & Phân tích Thế cờ (`services/agent-service/app/socratic/chess_engine.py`):**
  - Cài đặt thuần `python-chess` với tìm kiếm **Alpha-Beta + Quiescence + Piece-Square Tables (PST)**, hỗ trợ 3 mức bot (`600 / 1000 / 1400` Elo), kiểm tra biến chiếu hết thay thế (*alternative forced-mate check*), đánh giá sai số centipawn (`best | good | inaccuracy | mistake | blunder`) kèm `refutationMoveUci` / `refutationSan`, và phân tích thế cờ tùy chỉnh (`custom_fen`).
- **Zero-Leak Invariant & Guardrail 2 lớp (`guardrails.py`):**
  - **Tầng API Server-side:** `StudentPuzzleView` và toàn bộ endpoint học viên `/api/v1/chess/*`, Socket.IO `/chess` tước bỏ hoàn toàn `solutionMovesUci`, `solutionSan`, `tacticalMotifNotes`; lượt chat của học viên không chứa `misconceptionCode`, `bktTrace`, `guardrailAudit`, hay `agentPipelineTrace`.
  - **Lớp 1 (Firewall):** Chuẩn hóa NFKC, loại bỏ ký tự zero-width, ánh xạ homoglyph Cyrillic để chặn Prompt Injection song ngữ Việt/Anh (`blocked_injection`).
  - **Lớp 2 (`python-chess` Move-Spoiler Detector + Earned Confirmation):** Chặn rò rỉ nước đi dưới mọi hình thức — ký hiệu SAN (`Qh7#`, `Nf7+`, `O-O`), UCI (`e2e4`), và câu tự nhiên Việt/Anh kết hợp tên quân + ô cờ (*"đưa Hậu lên h7"*, *"Queen to h7"*); chỉ xác nhận giải đúng khi `student_solved == True` trên bàn cờ; bộ lọc `BoardAnnotation` sanitizer loại bỏ mọi mũi tên trùng nước đi đúng và không hiển thị ô đích; vòng viết lại tối đa 2 lần + fallback an toàn 0% rò rỉ.
- **Sư phạm Tất định: 16 Kỹ năng Cờ Vua, `CHESS-01..16` & Corbett–Anderson BKT:**
  - **Knowledge Graph 16 kỹ năng (4 chương DAG, 22 cạnh tiên quyết):** bao phủ từ *An toàn quân & Chiếu hết*, *Đòn chiến thuật cơ bản*, *Khai cuộc & Kiểm soát trung tâm* đến *Tàn cuộc & Tính biến sâu*; hỗ trợ Neo4j Cypher (`NEO4J_URI`) hoặc fallback in-memory tự động và đề xuất *Prerequisite Detour* khi $P(L) < 0.70$.
  - **16 Bộ phát hiện lỗi chiến thuật cấu trúc (`CHESS-01..16`):** nhận diện lỗi treo quân, bỏ lỡ chiếu hết 1–2 nước, chiếu hết hàng cuối, bẫy hòa pat, đòn chĩa Mã, tấn công đôi Hậu, giằng, xiên/chiếu mở, bỏ bê trung tâm/nhập thành, quá tải quân bảo vệ, đánh lạc hướng, tốt thông, đối vua, thí quân sai lầm — hiển thị mô tả tiếng Việt/Anh tự nhiên cho học viên (không lộ mã nội bộ hay thuật ngữ thuật toán).
  - **BKT 4 tham số + Hint Discount:** $(P(L_0), P(T), P(G), P(S))$ với chiết khấu gợi ý 4 tầng (`L1: 1.00`, `L2: 0.75`, `L3: 0.50`, `L4: 0.35`).
- **Tách biệt Vai trò Nghiêm ngặt (Consumer vs Coach RBAC):**
  - **Trang chủ (`#home`):** Bàn cờ pixel tương tác trực tiếp với 3 khoảnh khắc huấn luyện (*Bỏ lỡ đòn đôi*, *Cảnh báo nước đi sai*, *Tự tìm nước chiếu hết*), 2 CTA *"Bắt đầu học miễn phí"* (`#register`) và *"Đăng nhập"* (`#login`), không lộ thuật ngữ kỹ thuật hay nút Demo trực tiếp.
  - **Đăng nhập / Đăng ký (`#login`, `#register`):** Đăng ký công khai khóa cứng vai trò `student`; cuối trang `#login` có mục thu gọn `<details>` *"Trải nghiệm nhanh không cần tài khoản"* cho Demo Học viên, Demo Huấn luyện viên và Chế độ Khách.
  - **Cổng Học viên (`student`):** `#onboarding` + 4 tab (`Hôm nay`, `Lộ trình`, `Bàn cờ`, `Tiến bộ`) cùng `#settings`. Hỗ trợ 3 chế độ chơi trên `#board`: *Giải thế cờ* (`puzzle`), *Đấu với Bot* (`practice_game`: `600/1000/1400` Elo), và *Thế cờ tùy chỉnh* (`custom_fen`) kèm nháp tính biến (`scratchpadText`).
  - **Cổng Huấn luyện viên (`instructor | admin`, `#coach`):** 4 tab riêng biệt (`1. Tổng quan học viên`, `2. Kho thế cờ & Lộ trình`, `3. Phản hồi học viên` HITL & Guardrail Audit, `4. Phòng Kiểm định AI` với bộ benchmark cờ vua thuần).

---

## Cấu trúc Monorepo (4 Tầng)

```text
├── apps/
│   ├── api/                 # NestJS 11 + Drizzle ORM + PostgreSQL 17 + chess.js + SSE & Socket.IO /chess
│   └── web/                 # React 19 + Vite 7 + Tailwind CSS v4 + 16-bit Pixel Chess SVG (chess.js)
├── packages/
│   └── contracts/           # Zod v4 schemas & TypeScript contracts (@pyneath/contracts)
├── services/
│   └── agent-service/       # Python 3.12 + FastAPI + LangGraph + python-chess + BKT + KG + Benchmarks
├── docs/                    # 5 tài liệu đề tài & nghiệm thu VIN-02
├── scripts/                 # Kiểm thử tải HTTP (load-core.cjs), kiểm toán bảo mật & xác minh restore DB
└── tests/e2e/               # Playwright Chromium E2E (landing.spec.ts, socratic-live.spec.ts) + Axe WCAG AA
```

---

## Chạy cục bộ (Windows PowerShell 5.1)

```powershell
# 1. Khởi động PostgreSQL 17 cục bộ (cổng 5433) và chạy migration (gồm 0015_vin02_chess_socratic.sql)
docker compose -f compose.local.yml up -d --wait postgres
$env:API_DATABASE_URL='postgresql://pyneath_local:pyneath_local_password@127.0.0.1:5433/pyneath_review'
pnpm.cmd --filter @pyneath/api db:migrate

# 2. Khởi động Python Chess Agent Service (:8090)
$env:AGENT_INTERNAL_SECRET='pyneath-local-agent-secret'
services\agent-service\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir services\agent-service --host 127.0.0.1 --port 8090

# 3. Khởi động NestJS API (:8081) và React Web (:5173)
pnpm.cmd dev:api
pnpm.cmd dev
```

---

## 5 Cổng Nghiệm Thu (Verification Gates)

1. **Gate 1 — Frozen lockfile, lint, build & tooling:**
   ```powershell
   pnpm.cmd install --frozen-lockfile; pnpm.cmd lint; pnpm.cmd build; pnpm.cmd test:tooling
   ```
2. **Gate 2 — Python Chess Socratic Agent Service:**
   ```powershell
   services\agent-service\.venv\Scripts\python.exe -m pytest services\agent-service\tests -v
   ```
3. **Gate 3 — Web unit tests (`Vitest` + `PixelChessBoard` + boundary checks):**
   ```powershell
   pnpm.cmd --filter @pyneath/web test
   ```
4. **Gate 4 — API unit & PostgreSQL 17 integration tests (`0` skips):**
   ```powershell
   docker compose -f compose.local.yml up -d --wait postgres; $env:PYNEATH_TEST_DATABASE_URL='postgresql://pyneath_local:pyneath_local_password@127.0.0.1:5433/pyneath_review'; $env:API_DATABASE_URL=$env:PYNEATH_TEST_DATABASE_URL; pnpm.cmd --filter @pyneath/api db:migrate; pnpm.cmd --filter @pyneath/api test
   ```
5. **Gate 5 — Playwright Chromium E2E, Axe WCAG AA & Visual QA (`1440x900`, `1280x800`, `390x844`):**
   ```powershell
   npx.cmd playwright test tests/e2e/landing.spec.ts tests/e2e/socratic-live.spec.ts --project=chromium-desktop
   ```

---

## Triển khai Production (Railway & Vercel — PowerShell 5.1)

```powershell
# 1. Triển khai Python Chess Agent Service lên Railway
railway.cmd up ./services/agent-service --path-as-root -s agent-service -c

# 2. Triển khai NestJS API (preDeployCommand tự chạy node scripts/migrate.cjs)
railway.cmd up -s api --verbose

# 3. Triển khai Web Frontend lên Vercel
vercel.cmd deploy --prod --yes
```

Xem chi tiết tài liệu tại [docs/README.md](docs/README.md).
