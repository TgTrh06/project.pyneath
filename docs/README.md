# Tài liệu Đề tài VIN-02 — Pyneath: Huấn luyện viên Cờ Vua Chiến thuật Socratic

Bộ tài liệu tinh gọn phục vụ bảo vệ khóa luận và nghiệm thu kỹ thuật cho **VIN-02: Pyneath — Huấn luyện viên Cờ Vua Chiến thuật Socratic**.

| Tài liệu | Nội dung chính |
|---|---|
| [01. Đề cương & Bài toán VIN-02](01-thesis-proposal-vin02.md) | Bối cảnh sư phạm cờ vua, 3 hạn chế của gia sư LLM thuần túy, mục tiêu khoa học và mô hình Neuro-Symbolic Socratic cho chiến thuật cờ vua. |
| [02. Kiến trúc Hệ thống, KG & BKT](02-architecture-and-kg.md) | Kiến trúc 4 tầng (`contracts`, `agent-service`, `api`, `web`), động cơ Alpha-Beta + Quiescence + PST, Knowledge Graph 16 kỹ năng (4 chương DAG, 22 cạnh), BKT 4 tham số + Hint Discount, `CHESS-01..16`, LangGraph 3-Agent (`Beeknoee -> OpenRouter -> OpenAI`) và Guardrail 2 lớp `python-chess`. |
| [03. Phương pháp Benchmark & Kết quả](03-benchmark-methodology-and-results.md) | Quy trình đánh giá 3 bộ dữ liệu cờ vua thuần (`chess_tactics_misconceptions.json` 48 thế, `chess_adversarial_spoilers.json` 36 ca, `chess_bkt_sequences.json` 14 chuỗi), kết quả đo đạc, 5 cổng kiểm thử tự động và kiểm thử tải HTTP (`scripts/load-core.cjs`). |
| [04. Kịch bản Demo Bảo vệ Khóa luận](04-defense-demo-script.md) | Kịch bản trình diễn trực tiếp 5–7 phút qua Trang chủ `#home` (Pixel Chess Preview), Cổng Học viên (`#today`, `#path`, `#board`, `#progress`), Chặn Prompt Injection & Refutation Preview, và Cổng Huấn luyện viên (`#coach` RBAC, HITL & Phòng Kiểm định AI). |
