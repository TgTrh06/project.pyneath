# 02. Kiến trúc Hệ thống, Knowledge Graph & BKT

## 1. Kiến trúc 4 Tầng & Hợp đồng Zero-Leak
Hệ thống được tổ chức thành 4 tầng tách biệt với ranh giới module được kiểm soát tự động (`check-boundaries.cjs`):

1. **`packages/contracts` (`@pyneath/contracts`):** Định nghĩa các schema Zod v4 dùng chung cho định danh (`student | instructor | admin`), 16 kỹ năng cờ vua, `BoardAnnotations`, `StudentPuzzleView` (`.strict()`, loại bỏ hoàn toàn `solutionMovesUci`, `solutionSan`, `tacticalMotifNotes`), `CoachPuzzleView`, phiên luyện tập (`puzzle | practice_game | custom_fen`), sự kiện SSE `chessStreamEventSchema` và báo cáo benchmark cờ vua.
2. **`apps/web` (React 19 + `chess.js`):**
   - Giao diện bàn cờ 16-bit Pixel Art SVG (`PixelChessBoard.tsx` + `PixelChessPieces.tsx`) tỷ lệ `1:1`, hỗ trợ click-to-move, kéo-thả, chọn quân phong cấp, xoay bàn cờ, hiển thị `BoardAnnotations` và hoạt ảnh **Refutation Preview** (~1100ms).
   - Gửi nước đi qua `POST /api/v1/chess/sessions/:id/move` hoặc trao đổi chiến thuật qua SSE `POST /api/v1/chess/sessions/:id/chat/stream` (Fetch `ReadableStream` + CSRF `X-XSRF-TOKEN`) và đồng bộ realtime qua Socket.IO `/chess`.
3. **`apps/api` (NestJS 11 + Drizzle ORM + PostgreSQL 17 + `chess.js`):**
   - Xác thực phiên HTTP-only cookie, kiểm tra RBAC (`instructor | admin` cho `/api/v1/chess/coach/*`, trả `403 FORBIDDEN` cho `student`) và quyền sở hữu session.
   - Kiểm chứng tính hợp lệ FIDE của FEN và nước đi UCI qua `chess.js` (`v1.x` bọc `try/catch`).
   - Ánh xạ dữ liệu trả về học viên bằng `toStudentPuzzleView`, `toStudentChessTurnDto`, `toChessSessionView` (tước `solutionMovesUci`, `solutionSan`, `tacticalMotifNotes`, gán `misconceptionCode: null`, `bktTrace: null`, `guardrailAudit: null`, `agentPipelineTrace: []`).
   - Giao tiếp bảo mật với `agent-service` qua header `X-Agent-Internal-Secret` (`/internal/v1/chess/*`), lưu bền vững trên 11 bảng `chess_*` (`0015_vin02_chess_socratic.sql`).
4. **`services/agent-service` (Python 3.12 + FastAPI + `python-chess` + LangGraph):**
   - Thực thi động cơ cờ vua tất định, phát hiện `CHESS-01..16`, tính BKT, lập kế hoạch Socratic qua LangGraph 3-Agent và kiểm duyệt Guardrail 2 lớp.

---

## 2. Động cơ Chiến thuật `chess_engine.py` (`python-chess`)
Không phụ thuộc binary UCI bên ngoài (chạy đồng nhất trên Windows và Railway Linux Docker), `chess_engine.py` triển khai:
- **Hàm lượng giá tĩnh:** Giá trị quân (`P=100, N=320, B=330, R=500, Q=900, K=20000`), Piece-Square Tables (PST) chuyển pha midgame/endgame theo vật chất không phải tốt, thưởng cặp Tượng (`+30cp`), tốt thông, Xe trên cột mở (`+20cp`) và khiên tốt bảo vệ Vua (`+25cp`).
- **Tìm kiếm Alpha-Beta + Quiescence:** Sắp xếp nước đi theo MVV-LVA + nước chiếu + phong cấp, tính khoảng cách chiếu hết (`MATE_SCORE - ply`) và tìm kiếm tĩnh `quiescence(max_q_depth=4)` trên các nước ăn quân/chiếu.
- **3 cấp độ Bot (`practice_game`):** `600` (độ sâu 1, chọn ngẫu nhiên có trọng số trong top 4), `1000` (độ sâu 2, trong biên `60cp`), `1400` (độ sâu 3 + Quiescence, nước đi tối ưu tất định).
- **Đánh giá nước đi (`evaluate_move`) & Phân tích FEN (`analyze_fen_position`):**
  - Kiểm tra khớp `solutionMovesUci` hoặc *alternative forced-mate* (nếu người chơi tìm được đường chiếu hết cưỡng bức hợp lệ khác trong số nước tương đương).
  - Phân loại chất lượng nước đi theo `eval_loss_cp`: `best` ($\le 25\text{cp}$ hoặc giải đúng), `good` ($\le 70\text{cp}$), `inaccuracy` ($\le 150\text{cp}$), `mistake` ($\le 280\text{cp}$), `blunder` ($> 280\text{cp}$ hoặc để đối thủ chiếu hết 1–2 nước), đồng thời sinh `refutationMoveUci` & `refutationSan`.

---

## 3. Knowledge Graph 16 Kỹ năng Cờ Vua (4 Chương DAG, 22 Cạnh)
Đồ thị tiên quyết được kiểm tra phi chu trình bằng sắp xếp tô-pô Kahn (`TOPO_ORDER`), hỗ trợ **Neo4j Cypher** (`NEO4J_URI`) hoặc **In-Memory Fallback** tự động:

- **Chương 1 (`tier: 1`) — *An toàn quân & Chiếu hết* (`Piece Safety & Checkmate`):**
  - `chess_hanging_piece` (`CHESS-SK-01`) — Bắt quân không được bảo vệ & Tránh treo quân
  - `chess_mate_in_one` (`CHESS-SK-02`) — Chiếu hết trong 1 nước
  - `chess_back_rank_mate` (`CHESS-SK-03`) — Chiếu hết hàng cuối
  - `chess_stalemate_trap` (`CHESS-SK-04`) — Tránh bẫy hòa pat & Nước ép
- **Chương 2 (`tier: 2`) — *Đòn chiến thuật cơ bản* (`Basic Tactical Motifs`):**
  - `chess_knight_fork` (`CHESS-SK-05`) — Đòn chĩa Mã
  - `chess_queen_double_attack` (`CHESS-SK-06`) — Đòn tấn công đôi của Hậu
  - `chess_absolute_pin` (`CHESS-SK-07`) — Đòn giằng tuyệt đối
  - `chess_skewer_discovered` (`CHESS-SK-08`) — Đòn xiên & Chiếu mở / Tấn công mở
- **Chương 3 (`tier: 3`) — *Khai cuộc & Kiểm soát trung tâm* (`Opening & Center Control`):**
  - `chess_center_development` (`CHESS-SK-09`) — Kiểm soát trung tâm & Phát triển quân
  - `chess_king_safety_castling` (`CHESS-SK-10`) — An toàn Vua & Nhập thành đúng lúc
  - `chess_remove_defender` (`CHESS-SK-11`) — Loại bỏ quân bảo vệ
  - `chess_deflection_decoy` (`CHESS-SK-12`) — Đánh lạc hướng & Thu hút quân
- **Chương 4 (`tier: 4`) — *Tàn cuộc & Tính biến sâu* (`Endgame & Deep Calculation`):**
  - `chess_passed_pawn_promotion` (`CHESS-SK-13`) — Tốt thông & Phong cấp
  - `chess_king_opposition` (`CHESS-SK-14`) — Đối vua trong tàn cuộc tốt
  - `chess_mate_in_two` (`CHESS-SK-15`) — Chiếu hết trong 2 nước
  - `chess_tactical_sacrifice` (`CHESS-SK-16`) — Thí quân chiến thuật mở đường

---

## 4. Phương trình BKT Corbett–Anderson & 16 Bộ phát hiện `CHESS-01..16`
Mỗi kỹ năng có bộ tham số $(P(L_0), P(T), P(G), P(S))$ với $P(G) + P(S) < 1$ và hệ số chiết khấu gợi ý theo 4 tầng (`L1: 1.00`, `L2: 0.75`, `L3: 0.50`, `L4: 0.35`):

$$P(T_{\text{eff}}) = P(T) \cdot \text{discount}(\text{hintLevel})$$

Cập nhật hậu nghiệm từ quan sát $O_t \in \{\text{correct}, \text{incorrect}\}$:
- Nếu đúng: $P(L_{t-1} \mid \text{correct}) = \dfrac{P(L_{t-1})(1 - P(S))}{P(L_{t-1})(1 - P(S)) + (1 - P(L_{t-1}))P(G)}$
- Nếu sai: $P(L_{t-1} \mid \text{incorrect}) = \dfrac{P(L_{t-1})P(S)}{P(L_{t-1})P(S) + (1 - P(L_{t-1}))(1 - P(G))}$
- Chuyển trạng thái: $P(L_t) = \text{clamp}\big(P(L_{t-1} \mid O_t) + (1 - P(L_{t-1} \mid O_t)) P(T_{\text{eff}}),\; 0.01,\; 0.99\big)$

Phân loại trạng thái ZPD:
- `locked`: tồn tại kỹ năng tiên quyết có $P(L) < 0.70$ (tự động đề xuất *Prerequisite Detour*).
- `mastered`: các tiên quyết $\ge 0.70$ và $P(L_t) \ge 0.85$.
- `zpd_ready`: các tiên quyết $\ge 0.70$ và $0.35 \le P(L_t) < 0.85$.
- `needs_remediation`: các tiên quyết $\ge 0.70$ và $P(L_t) < 0.35$.

Song song, `misconceptions.py` cài đặt 16 bộ phát hiện lỗi cấu trúc `CHESS-01..16` ánh xạ 1-1 với 16 kỹ năng (ví dụ `CHESS-01` treo quân/SEE < 0, `CHESS-02` bỏ lỡ chiếu hết 1 nước, `CHESS-03` hở hàng cuối, `CHESS-04` bẫy hòa pat, `CHESS-05` bỏ sót chĩa Mã, ..., `CHESS-16` thí quân không đủ bù đắp). Giao diện học viên chỉ nhận tên mô tả tự nhiên tiếng Việt/Anh (`misconceptionTitle`), tuyệt đối không lộ mã `CHESS-XX`.

---

## 5. Pipeline LangGraph 3-Agent & Dual-Layer Guardrail
Pipeline `graph.py` vận hành qua 3 nút chính (truyền tối đa 10 lượt `history` + FEN hiện tại + nước phản đòn `refutationSan` vào `llm_client.py` với chuỗi dự phòng `Beeknoee -> OpenRouter -> OpenAI -> deterministic`):
1. **`tactical_analyst`:** Chạy Firewall Lớp 1 trên tin nhắn học viên; gọi `chess_engine.evaluate_move` (hoặc `analyze_fen_position`) và `detect_chess_misconception` (`CHESS-01..16`).
2. **`bkt_pedagogical_planner`:** Cập nhật BKT tất định (chỉ khi có nước đi trên bàn cờ hoặc kiểm tra năng lực; bỏ qua khi bị chặn injection hoặc câu hỏi thuần túy), xây dựng `BoardAnnotations` tăng tiến theo cấp độ gợi ý, gọi Live LLM hoặc fallback Socratic tự nhiên (giọng huấn luyện viên thân thiện, không thẻ debug `[L1]`, `CHESS-*`, `BKT`, `ZPD`, `Guardrail`, `VIN-02`).
3. **`guardrail_verifier` (Guardrail Lớp 2 + Sanitizer):**
   - **Earned Confirmation:** Cấm khen hoặc xác nhận đúng nếu `student_solved == False`.
   - **Move-Spoiler Detector (`python-chess`):** Sinh tập nước đi cấm `forbidden_moves = solution_moves_uci ∪ {best_move_uci}` và biến thể SAN (`Qh7#`, `Qh7`, `Nf7+`, `Nf7`, `O-O`), UCI (`e2e4`), cùng kiểm tra cụm *quân + ô cờ* tự nhiên Việt/Anh trong cửa sổ $\le 35$ ký tự (như *"đưa Hậu lên h7"*, *"Queen to h7"*).
   - **Debug Tag Stripper & Rewrite Loop:** Lọc bỏ mọi thẻ kỹ thuật nếu LLM lỡ sinh ra; viết lại tối đa 2 lần trước khi rơi về fallback Socratic tất định 0% rò rỉ.
   - **`sanitize_board_annotations`:** Xóa mọi mũi tên `attackArrows` trùng cặp `(from, to)` của nước đi đúng và chỉ bật `candidatePieceSquare` (ô xuất phát, không bao giờ là ô đích) từ cấp độ gợi ý 3 trở lên.
