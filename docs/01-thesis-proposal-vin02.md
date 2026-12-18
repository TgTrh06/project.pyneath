# 01. Đề cương Khóa luận VIN-02: Pyneath — Huấn luyện viên Cờ Vua Chiến thuật Socratic

## 1. Đặt vấn đề & Động lực nghiên cứu
Các công cụ học cờ vua phổ biến hiện nay thường rơi vào một trong hai thái cực: hoặc chỉ hiển thị thanh đánh giá điểm số và nước đi mạnh nhất của engine (làm người học phụ thuộc đáp án mà không hiểu lý do chiến thuật), hoặc sử dụng chatbot LLM thuần túy vốn mắc 3 hạn chế nghiêm trọng:
1. **Rò rỉ nước đi đúng sớm (Move-Spoiler Leakage):** Khi học viên xin gợi ý hoặc dùng Prompt Injection (song ngữ Việt/Anh, ký tự ẩn, đồng hình Cyrillic), LLM dễ đọc thẳng ký hiệu nước đi (`Qh7#`, `e2e4`) hoặc diễn đạt tự nhiên (*"đưa Hậu lên h7"*) thay vì đặt câu hỏi gợi mở Socratic.
2. **Ảo giác đánh giá thế cờ & năng lực (Unverified Tactical & Mastery Tracking):** LLM thuần túy dễ phán đoán sai tính hợp lệ của nước đi theo luật FIDE, khen nhầm nước đi sai (*premature praise*), hoặc tự ước lượng mức độ thành thạo thiếu nhất quán và không giải thích được.
3. **Thiếu cấu trúc kỹ năng tiên quyết (Prerequisite Blindness):** Khi học viên mắc lỗi ở các kỹ năng phức hợp như *Chiếu hết trong 2 nước* hay *Đánh lạc hướng*, hệ thống thiếu đồ thị phụ thuộc để truy vết lỗ hổng nền tảng (*Bắt quân treo*, *Chiếu hết trong 1 nước*, *Loại bỏ quân bảo vệ*).

## 2. Mục tiêu của VIN-02
Xây dựng **Pyneath: Huấn luyện viên Cờ Vua Chiến thuật Socratic**, kết hợp **động cơ chiến thuật tất định (`python-chess` + `chess.js`)** với **hội thoại Socratic đa tác tử (LangGraph)** và **mô hình hóa người học (BKT + Knowledge Graph)**:
- **Zero-Leak Invariant (0% rò rỉ nước đi):** Toàn bộ `StudentPuzzleView` và API phía học viên không bao giờ chứa `solutionMovesUci`, `solutionSan` hay `tacticalMotifNotes`. Mọi phản hồi của gia sư đều đi qua Firewall Lớp 1 (NFKC + zero-width + Cyrillic homoglyph) và Bộ phát hiện rò rỉ nước đi Lớp 2 (`python-chess` kiểm tra SAN, UCI và cụm quân+ô tự nhiên Việt/Anh), quy tắc **Earned Confirmation** (chỉ xác nhận đúng khi `student_solved == True` trên bàn cờ) và `BoardAnnotation` sanitizer.
- **Động cơ Chiến thuật & Phản hồi Trực quan:** Tìm kiếm Alpha-Beta + Quiescence + PST với 3 mức bot (`600 / 1000 / 1400` Elo), kiểm tra chiếu hết thay thế, phân loại chất lượng nước đi (`best | good | inaccuracy | mistake | blunder`), phát hiện 16 lỗi chiến thuật cấu trúc `CHESS-01..16`, và phát lại nước phản đòn (**Refutation Preview**) trên bàn cờ 16-bit Pixel Art SVG.
- **Corbett–Anderson BKT tất định + Hint Discount:** Theo dõi xác suất thành thạo $P(L_t) \in [0.01, 0.99]$ theo 4 tầng gợi ý (`L1..L4`) để phân loại Vùng phát triển gần (ZPD) một cách minh bạch, giải thích được.
- **Knowledge Graph 16 kỹ năng cờ vua (4 chương DAG):** Mô hình hóa quan hệ `PREREQUISITE_OF` qua 22 cạnh trên Neo4j Cypher hoặc fallback in-memory, tự động đề xuất *Prerequisite Detour* khi kỹ năng tiên quyết có $P(L) < 0.70$.
- **Tách biệt Vai trò Người học & Huấn luyện viên (Strict RBAC):** Giao diện học viên (`#today`, `#path`, `#board`, `#progress`) hoàn toàn tự nhiên, không chứa thuật ngữ kỹ thuật hay mã lỗi thô; trong khi Huấn luyện viên (`instructor | admin`, `#coach`) có toàn quyền giám sát Heatmap thành thạo lớp học, Kho thế cờ CRUD, Phản hồi học viên (HITL + Guardrail Audit) và Phòng Kiểm định AI.

## 3. Phạm vi công nghệ (4 Tầng)
- **Tầng 1 — Shared Contracts (`packages/contracts`):** `@pyneath/contracts` (Zod v4 schemas, strict Zero-Leak DTOs, `BoardAnnotations`, chess benchmark & session contracts).
- **Tầng 2 — AI & Tactical Compute Engine (`services/agent-service`):** Python 3.12, FastAPI, `python-chess`, Alpha-Beta + Quiescence + PST, LangGraph 3-Agent (`Beeknoee -> OpenRouter -> OpenAI`), Neo4j driver, BKT & Chess Benchmark Suite.
- **Tầng 3 — Core API & Realtime (`apps/api`):** NestJS 11, Drizzle ORM, PostgreSQL 17 (`0015_vin02_chess_socratic.sql` với 11 bảng `chess_*`), `chess.js` xác thực hợp lệ nước đi/FEN, SSE `/api/v1/chess/sessions/:id/chat/stream` và Socket.IO `/chess`.
- **Tầng 4 — Web Studio (`apps/web`):** React 19, Vite 7, Tailwind CSS v4, bàn cờ 16-bit Pixel Art SVG (`PixelChessPieces.tsx` & `PixelChessBoard.tsx` dùng `chess.js`) đồng bộ trên 5 Calm Botanical themes.
