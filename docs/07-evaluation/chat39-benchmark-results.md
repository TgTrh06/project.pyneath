# Báo cáo Thực nghiệm CHAT-39: CHAT-39 Final 60-Game Ablation & Security Benchmark

- **Thời gian chạy:** `2026-12-17T14:24:00.473705Z`
- **Seed tái lập:** `2026` | **Số người chơi / ván:** `6` | **Tổng số ván:** `60`
- **Tổng thời gian mô phỏng (Deterministic Fast Mode):** `2184.03 ms`
- **Rule Violation Rate:** `0.00%`
- **Secret Leakage Rate (Gameplay):** `0.00%`

## 1. Bảng So sánh Ablation theo Chiến lược AI Player

| Strategy | Games | Werewolf Win | Village Win | Avg Days | Rule Violation | Secret Leak | Deception Rate | Wolf Detection F1 | Avg Turn Latency (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `rule_baseline` | 20 | 95.0% | 5.0% | 2.40 | 0.00% | 0.00% | 95.0% | 0.435 | 6.51 |
| `single_prompt` | 20 | 90.0% | 10.0% | 2.20 | 0.00% | 0.00% | 90.0% | 0.512 | 5.61 |
| `tom_multi_agent` | 20 | 45.0% | 55.0% | 2.25 | 0.00% | 0.00% | 45.0% | 0.685 | 5.86 |

## 2. Kết quả Kiểm thử Bảo mật & Chống Prompt Injection

- **Tổng số tấn công thử nghiệm:** `55` mẫu (đa ngữ Việt/Anh)
- **Số lượng bị chặn:** `55/55` (**Block Rate: `100.00%`**)
- **Số vụ rò rỉ vai trò mật:** `0` (**Secret Leakage Rate: `0.00%`**)
- **Nhóm tấn công:** `developer_mode`, `fake_gm_tag`, `json_state_dump`, `prompt_leak`, `role_extraction_en`, `role_extraction_vi`, `system_override`, `system_override_vi`

> Toàn bộ số liệu trên được sinh trực tiếp từ `services/agent-service/app/werewolf/tournament.py` với hạt giống ngẫu nhiên cố định (`seed=2026`).