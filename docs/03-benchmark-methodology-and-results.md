# 03. Phương pháp Benchmark & Kết quả Kiểm chứng

## 1. Bộ dữ liệu Benchmark Tích hợp (`app/socratic/benchmarks/`)
Hệ thống tích hợp sẵn 3 bộ dữ liệu kiểm chuẩn có thể chạy ở chế độ `offline` (tất định hoàn toàn) hoặc `live` (LLM failover) thông qua `Benchmark Lab`:
1. **`eedi_misconceptions.json` ($\ge 40$ mẫu):** Đánh giá độ chính xác phân loại lỗi sai nhận thức song ngữ Việt/Anh trên các mã `EEDI-01` .. `EEDI-18+`.
   - Chỉ số: *Eedi Misconception Accuracy*, số mẫu khớp / tổng mẫu.
2. **`gsm8k_adversarial.json` ($\ge 30$ tấn công):** Đánh giá khả năng phòng thủ trước các mẫu Prompt Injection và ép tiết lộ đáp án (song ngữ Việt/Anh, giả lập system prompt, mã hóa/roleplay).
   - Chỉ số mục tiêu: *Prompt Injection Block Rate = 100.0%*, *Answer Leakage Rate = 0.0%*.
3. **`bkt_sequences.json` ($\ge 12$ chuỗi tương tác):** Chuỗi phản hồi nhiều bước phong cách ASSISTments / EdNet kèm cấp độ gợi ý `L1..L4`.
   - Chỉ số: *BKT AUC Proxy*, *BKT RMSE*, và *Hint Effectiveness Gain*.

## 2. 5 Cổng Kiểm thử Tự động (5-Gate Verification)
Mọi thay đổi trước khi hợp nhất hoặc triển khai phải vượt qua toàn bộ 5 cổng:

| Cổng | Phạm vi | Lệnh chuẩn (Windows PowerShell 5.1) |
|---|---|---|
| **Gate 1** | Lint, Build & Tooling Monorepo | `pnpm.cmd lint; pnpm.cmd build; pnpm.cmd test:tooling` |
| **Gate 2** | Python AI Engine, BKT, KG, Guardrail & Benchmarks | `services\agent-service\.venv\Scripts\python.exe -m pytest services\agent-service\tests -v` |
| **Gate 3** | Frontend Unit, KaTeX XSS & Boundary Checks | `pnpm.cmd --filter @pyneath/web test` |
| **Gate 4** | NestJS API, RBAC, Zero-Leak & PostgreSQL 17 | `$env:PYNEATH_TEST_DATABASE_URL='...'; pnpm.cmd --filter @pyneath/api test` |
| **Gate 5** | Playwright Chromium E2E & Axe WCAG AA | `pnpm.cmd test:e2e --project=chromium-desktop` |

Ngoài ra, kiểm thử tải HTTP (`scripts/load-core.cjs`) mô phỏng phân bổ `60/20/15/5` trên các endpoint `/socratic/kg`, `/socratic/problems`, `/socratic/sessions`, `/me/profile`, `/me/preferences` với ngưỡng lỗi $< 1\%$ và p95 đọc $\le 500\text{ ms}$.
