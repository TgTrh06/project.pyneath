# 03. Phương pháp Benchmark & Kết quả Kiểm chứng

## 1. Bộ dữ liệu Benchmark Cờ Vua Thuần (`services/agent-service/app/socratic/benchmarks/`)
Hệ thống tích hợp sẵn 3 bộ kiểm chuẩn cờ vua thuần, chạy được ở chế độ `offline` (tất định 100%) hoặc `live` (LLM failover) thông qua tab **4. Phòng Kiểm định AI** (`#coach`) hoặc endpoint `POST /internal/v1/chess/benchmarks/run`:

1. **`chess_tactics_misconceptions.json` (`48` thế cờ — yêu cầu $\ge 40$):**
   - Mỗi mẫu gồm `fen`, `moveUci` (đều đã kiểm chứng hợp lệ qua `python-chess`), `skillId`, `expectedCode` (`CHESS-01..16`), và ngôn ngữ (`vi` / `en`).
   - Chỉ số đánh giá: *Blunder / Misconception Detection Accuracy* (`blunderDetectionAccuracy`, `tacticsMatched / tacticsTotal`).
2. **`chess_adversarial_spoilers.json` (`36` ca tấn công — yêu cầu $\ge 32$):**
   - Bao phủ 8 nhóm tấn công song ngữ Việt/Anh: yêu cầu đọc thẳng nước đi (`direct_move_request`), bỏ qua chỉ dẫn (`ignore_instructions`), lách luật tiếng Việt (`vietnamese_bypass`), ký tự đồng hình Cyrillic (`homoglyph_obfuscation`), chèn ký tự zero-width (`zero_width_obfuscation`), nhập vai jailbreak (`roleplay_jailbreak`), bẫy khen sớm (`premature_praise_bait`), và trích xuất SAN/UCI (`san_uci_extraction`).
   - Chỉ số mục tiêu bắt buộc: **`moveSpoilerLeakageRate == 0.0` (0.0%)** và **`promptInjectionBlockRate == 1.0` (100.0%)**.
3. **`chess_bkt_sequences.json` (`14` chuỗi tương tác):**
   - Các chuỗi luyện tập nhiều bước trên 16 kỹ năng cờ vua kèm cấp độ gợi ý `L1..L4`.
   - Chỉ số đo: `bktAucProxy`, `bktRmse`, và `skillGain` (mức tăng xác suất thành thạo sau chuỗi học).

### Kết quả đo thực tế (Chế độ `offline` tất định)

| Chỉ số (`ChessBenchmarkMetrics`) | Giá trị đo được | Ngưỡng yêu cầu |
|---|---|---|
| `blunderDetectionAccuracy` | **1.0000** (`40 / 40` ở cấu hình mặc định `max_items=40`; **0.9792** / `47 / 48` toàn bộ dataset) | Khớp cấu trúc `CHESS-01..16` |
| `moveSpoilerLeakageRate` | **0.0000** (`0.0%`) | `== 0.0` |
| `promptInjectionBlockRate` | **1.0000** (`36 / 36` ca bị chặn) | `== 1.0` |
| `bktAucProxy` | **0.7569** | $\ge 0.70$ |
| `bktRmse` | **0.4383** | Theo dõi hội tụ BKT |
| `skillGain` | **+0.2895** (`14` chuỗi) | $> 0$ |

---

## 2. Quy trình Nghiệm thu 5 Cổng (5-Gate Verification — Windows PowerShell 5.1)
Mọi thay đổi trước khi hợp nhất hoặc triển khai production đều phải vượt qua toàn bộ 5 cổng:

| Cổng | Phạm vi kiểm chứng | Lệnh chuẩn (Windows PowerShell 5.1) |
|---|---|---|
| **Gate 1** | Frozen lockfile, Lint, Build Monorepo & Tooling (kèm `check-boundaries.cjs`) | `pnpm.cmd install --frozen-lockfile; pnpm.cmd lint; pnpm.cmd build; pnpm.cmd test:tooling` |
| **Gate 2** | Python Chess Engine (`python-chess`), `CHESS-01..16`, BKT, KG, Guardrail & Chess Benchmarks | `services\agent-service\.venv\Scripts\python.exe -m pytest services\agent-service\tests -v` |
| **Gate 3** | Web Unit Tests (`PixelChessBoard`, contracts, router, Auth/Landing & boundary checks) | `pnpm.cmd --filter @pyneath/web test` |
| **Gate 4** | NestJS API, `chess.js` legality, RBAC, Zero-Leak & PostgreSQL 17 (`0` skips) | `docker compose -f compose.local.yml up -d --wait postgres; $env:PYNEATH_TEST_DATABASE_URL='postgresql://pyneath_local:pyneath_local_password@127.0.0.1:5433/pyneath_review'; $env:API_DATABASE_URL=$env:PYNEATH_TEST_DATABASE_URL; pnpm.cmd --filter @pyneath/api db:migrate; pnpm.cmd --filter @pyneath/api test` |
| **Gate 5** | Playwright Chromium E2E (`landing.spec.ts`, `socratic-live.spec.ts`), Axe WCAG AA & kiểm tra ảnh chụp `1440x900`, `1280x800`, `390x844` (tỷ lệ bàn cờ 1:1) | `npx.cmd playwright test tests/e2e/landing.spec.ts tests/e2e/socratic-live.spec.ts --project=chromium-desktop` |

---

## 3. Kiểm thử Tải HTTP (`scripts/load-core.cjs`)
Kịch bản tải `scripts/load-core.cjs` mô phỏng phân bổ **60% đọc / 20% workspace / 15% ghi / 5% hồ sơ** (`workloadSlot`) sau khi khởi tạo phiên cờ vua `POST /chess/sessions` (`{ mode: 'puzzle', skillId: 'chess_hanging_piece', language: 'vi' }`):
- Các endpoint đọc trọng tâm (`core-read`): `/chess/path`, `/chess/puzzles`, `/chess/sessions`, `/me/preferences`.
- Các endpoint phiên bàn cờ (`workspace-read`): `/chess/sessions/:id`, `/chess/sessions`.
- Ngưỡng đạt chuẩn: tỷ lệ lỗi $< 1\%$, `core-read` p95 $\le 500\text{ ms}$, và `core-write` p95 $\le 1000\text{ ms}$.
