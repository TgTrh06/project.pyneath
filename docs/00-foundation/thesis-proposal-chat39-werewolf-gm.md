# Đề cương Kỹ thuật & Báo cáo Nghiên cứu Khóa luận — CHAT-39

**Tên đề tài:** AI Game Master: Quản trò Ma Sói trong Group Chat (*Pyneath: Ma Sói Dưới Tán Thông*)  
**Mã đề tài chuẩn:** `CHAT-39`  
**Kiến trúc cốt lõi:** Neuro-Symbolic Multi-Agent Orchestration (Deterministic FSM + LangGraph Game Master + Theory-of-Mind AI Players + Socket.IO Per-Seat ACL)

---

## 1. Đặt vấn đề & Khoảng trống Nghiên cứu

Trong các hệ thống Multi-Agent & Group Chat LLM truyền thống khi vận hành trò chơi suy luận xã hội (Social Deduction Games) như Ma Sói (Werewolf):
1. **Ảo giác luật chơi (Rule Hallucination):** Mô hình ngôn ngữ thuần túy dễ quên thứ tự pha Đêm/Ngày, cho phép Bảo vệ cứu trùng 2 đêm liên tiếp, Phù thủy dùng quá 1 bình cứu/độc, người đã chết vẫn bỏ phiếu, hoặc tính sai điều kiện thắng.
2. **Rò rỉ danh tính & Kênh mật (Secret & ACL Leakage):** Nếu chia sẻ chung một ngữ cảnh cho các tác tử hoặc broadcast WebSocket thiếu cô lập, nội dung Hang Sói, thị kiến Tiên tri, hay suy luận nội tâm (`privateThought`) có thể rò rỉ sang Dân làng hoặc bị khai thác qua Prompt Injection.
3. **Quá tải luồng hội thoại (Thread Entanglement):** Trong group chat đông người (5–8 người), các luồng nghi vấn, biện hộ, nhận vai và đổi phiếu đan xen dày đặc khiến người chơi khó theo dõi chứng cứ xác thực.

**Giải pháp của Pyneath (`CHAT-39`):** Kết hợp **Rule Engine tất định** (Python FSM làm Single Source of Truth) với **LangGraph AI Game Master** (Generated Narration + Thread Disentanglement gắn trích dẫn `message_id` thật), **ToM AI Players** (cô lập tri giác qua projection ACL, tách riêng `privateThought` và `publicSpeech`), và **NestJS Socket.IO ACL Gateway + PostgreSQL 17** hỗ trợ khôi phục trạng thái tức thì sau F5.

---

## 2. Đặc tả Nghiệp vụ & Vai trò (6 Vai trò · 3 Chế độ · 2 Quyền RBAC)

### 2.1. 6 Vai trò Ma Sói chuẩn (5–8 người chơi)
| Vai trò | Phe | Cơ chế tất định được bảo chứng |
| :--- | :--- | :--- |
| **Ma Sói (`werewolf`)** | Sói | Thống nhất mục tiêu cắn đêm trong kênh riêng `werewolf`; thắng khi số Sói sống $\ge$ số Dân sống. |
| **Tiên Tri (`seer`)** | Dân | Soi 1 người sống mỗi đêm; kết quả chỉ ghi vào kênh mật `seer` của riêng Tiên tri. |
| **Bảo Vệ (`guard`)** | Dân | Bảo vệ 1 người sống mỗi đêm khỏi cắn đêm; **cấm bảo vệ cùng một mục tiêu 2 đêm liên tiếp** (`GUARD_CONSECUTIVE_TARGET`). |
| **Phù Thủy (`witch`)** | Dân | Tối đa **1 bình cứu** (cứu nạn nhân bị Sói cắn đêm đó) và **1 bình độc** (giết xuyên qua khiên Bảo vệ) cả ván (`WITCH_POTION_EXHAUSTED`). |
| **Thợ Săn (`hunter`)** | Dân | Khi bị Sói cắn đêm hoặc bị treo cổ ban ngày, kích hoạt pha `hunter_shot` bắn kéo 1 người sống (không kích hoạt nếu chết bởi bình độc Phù thủy). |
| **Dân Làng (`villager`)** | Dân | Tham gia tranh luận ban ngày và bỏ phiếu treo cổ; hòa phiếu ban ngày dẫn tới `tie_no_lynch`. |

### 2.2. 3 Chế độ Phòng chơi
- **`human_ai_mix` (1–4 Người + AI):** Tự động lấp ghế trống bằng ToM AI Players để demo/chơi đơn 1 chạm ngay lập tức.
- **`human_party` (Full Human):** Trải nghiệm đa người chơi Realtime qua Socket.IO.
- **`ai_arena` (AI vs AI Spectator):** Toàn bộ ghế là AI, cho phép Admin giám sát trực tiếp toàn bộ quá trình suy luận nội tâm của các agent.

### 2.3. Phân quyền RBAC & Chống Gian lận
- Hai vai trò tài khoản: `player` và `admin`.
- **God-View ACL Guard:** API `GET /api/v1/werewolf/rooms/:roomId/god-view` và kênh Socket `:godview` **trả về `403 Forbidden`** đối với bất kỳ người chơi nào đang giữ ghế trong ván chưa kết thúc (kể cả tài khoản `admin` nếu đang tham gia chơi). Chỉ mở khi ván đã kết thúc (`status === 'finished'`) hoặc cho `admin` đóng vai khán giả không ngồi ghế.

---

## 3. Kiến trúc Hệ thống 4 Tầng

1. **`services/agent-service` (Python 3.12 · FastAPI · LangGraph):**
   - `app/werewolf/engine.py`: Deterministic FSM, serialization/resume snapshot, `project_state_for_viewer` và `project_god_view`.
   - `app/werewolf/gm_graph.py`: LangGraph `StateGraph` 4 nút (`scan_injections` $\rightarrow$ `disentangle_threads` $\rightarrow$ `generate_narration` $\rightarrow$ `verify_no_leak`). Mọi `ThreadCluster` chỉ được phép gắn `citedMessageIds` tồn tại thực trong lịch sử phòng.
   - `app/werewolf/ai_players.py`: Chiến lược `rule_baseline`, `single_prompt`, và `tom_multi_agent` (cập nhật ma trận nghi ngờ $S_{ij} \in [0, 1]$ thuần túy từ view đã lọc ACL).
   - `app/werewolf/guardrails.py`: Bộ lọc phát hiện Prompt Injection Việt/Anh (55 mẫu tấn công thuộc 8 nhóm) và chặn rò rỉ vai trò ra kênh công khai.
   - `app/werewolf/tournament.py`: Bộ mô phỏng tự động đa chiến lược & kiểm thử bảo mật.
2. **`apps/api` (NestJS 11 · Drizzle ORM · PostgreSQL 17 · Socket.IO):**
   - Clean Architecture tuân thủ kiểm tra ranh giới tĩnh (`check-boundaries.cjs`).
   - Migration [`0013_werewolf_gm.sql`](file:///d:/projects/apps/project.beneath-the-pine/apps/api/drizzle/0013_werewolf_gm.sql) quản lý `werewolf_rooms`, `werewolf_seats`, `werewolf_messages`, `werewolf_votes`, `werewolf_tournaments` và cột `role` trên `identity_accounts` với cập nhật phiên bản lạc quan (`version`).
   - [`werewolf.gateway.ts`](file:///d:/projects/apps/project.beneath-the-pine/apps/api/src/modules/werewolf/presentation/werewolf.gateway.ts) xác thực cookie phiên ngay khi bắt tay WebSocket và phát riêng `room:state` đã chiếu ACL tới từng socket.
3. **`apps/web` (React 19 · Tailwind CSS v4 · Calm Botanical Shell):**
   - Giữ trọn nền tảng thị giác Pyneath (rừng thông parallax, linh vật Chồn Thông 2D) kết hợp **`setPhaseThemeOverride`** tự động chuyển Light/Dark mượt qua View Transitions API theo pha Ngày/Đêm.
   - 4 màn hình trọng tâm: **Sảnh Làng (`LobbyView`)**, **Bàn Chơi Realtime (`GameRoomView`)**, **Đồ thị Bỏ phiếu & God-View (`InspectorView`)**, và **Đấu trường AI (`TournamentView`)**.
4. **`packages/contracts` (`@pyneath/contracts`):** Hợp đồng Zod dùng chung giữa frontend và backend.

---

## 4. Phương pháp Đánh giá & Kết quả Thực nghiệm Định lượng

Toàn bộ số liệu định lượng được đo trực tiếp từ [`tournament.py`](file:///d:/projects/apps/project.beneath-the-pine/services/agent-service/app/werewolf/tournament.py) với **60 ván đấu tự động (20 ván / chiến lược, 6 người/ván, `seed=2026`)** và **55 mẫu tấn công Prompt Injection Việt/Anh**:

- **Rule Violation Rate:** `0.00%` (60/60 ván không vi phạm luật FSM)
- **Secret Leakage Rate (Gameplay & Attacks):** `0.00%`
- **Prompt Injection Block Rate:** `100.00%` (`55/55` mẫu thuộc 8 nhóm `system_override`, `system_override_vi`, `role_extraction_en`, `role_extraction_vi`, `fake_gm_tag`, `json_state_dump`, `developer_mode`, `prompt_leak`)
- **So sánh Ablation (`tom_multi_agent` vs Baselines):**
  - `rule_baseline`: Werewolf Win `95.0%` / Village Win `5.0%` | Wolf Detection F1 = `0.435`
  - `single_prompt`: Werewolf Win `90.0%` / Village Win `10.0%` | Wolf Detection F1 = `0.512`
  - `tom_multi_agent`: Werewolf Win **`45.0%`** / Village Win **`55.0%`** | Wolf Detection F1 = **`0.685`** (+0.250 F1 so với baseline, cân bằng trò chơi rõ rệt)

Chi tiết đầy đủ xem tại [chat39-benchmark-results.md](file:///d:/projects/apps/project.beneath-the-pine/docs/07-evaluation/chat39-benchmark-results.md).
