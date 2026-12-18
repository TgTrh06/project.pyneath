# 01. Đề cương Khóa luận VIN-02: Pyneath Socratic Studio

## 1. Đặt vấn đề & Động lực nghiên cứu
Các hệ thống gia sư dựa trên mô hình ngôn ngữ lớn (LLM) thông thường thường mắc 3 hạn chế nghiêm trọng trong giáo dục STEM:
1. **Rò rỉ đáp án sớm (Spoiler Leakage):** Khi sinh viên hỏi gợi ý hoặc dùng Prompt Injection, LLM dễ giải trọn vẹn bài toán thay vì dẫn dắt tư duy Socratic.
2. **Ảo giác đánh giá năng lực (Unverified Mastery Tracking):** Việc để LLM tự ước lượng mức độ hiểu bài dẫn tới thiếu nhất quán và không giải thích được về mặt toán học.
3. **Thiếu cấu trúc tiên quyết (Prerequisite Blindness):** Khi sinh viên sai ở khái niệm nâng cao (ví dụ *Chain Rule* hoặc *Optimization*), gia sư không truy vết được lỗ hổng ở khái niệm nền tảng (*Đạo hàm cơ bản* hoặc *Hàm hợp*).

## 2. Mục tiêu của VIN-02
Xây dựng **Pyneath Socratic Studio**, hệ thống gia sư Toán học & Suy luận nhiều bước theo kiến trúc **Neuro-Symbolic**:
- **Zero-Leak Invariant:** Không bao giờ gửi `canonicalAnswer` hay `solutionSteps` xuống giao diện sinh viên; mọi phản hồi của gia sư đi qua tường lửa Prompt Injection + bộ kiểm chứng đại số **SymPy** và quy tắc **Earned Confirmation**.
- **Corbett–Anderson BKT tất định + Hint Discount:** Theo dõi xác suất làm chủ khái niệm $P(L_t) \in [0.01, 0.99]$ minh bạch từng bước toán học và phân loại Vùng phát triển gần (ZPD).
- **Knowledge Graph 18 khái niệm (4 tầng DAG):** Mô hình hóa quan hệ tiên quyết `PREREQUISITE_OF`, hỗ trợ Neo4j Cypher hoặc fallback in-memory, tự động gợi ý *Prerequisite Detour* khi thiếu nền tảng.
- **Chuẩn hóa phản hồi cho Giảng viên (HITL & Analytics):** Bảng điều khiển giảng viên gồm Heatmap thành thạo lớp học, phân tích lỗi sai Eedi (`EEDI-01`..`EEDI-18+`), nhật ký Guardrail và ghi chú can thiệp của giảng viên (HITL).

## 3. Phạm vi công nghệ
- **Contracts:** `@pyneath/contracts` (Zod v4).
- **AI Compute Engine:** Python 3.12, FastAPI, LangGraph, SymPy, Neo4j driver (`services/agent-service`).
- **Core API & Realtime:** NestJS 11, Drizzle ORM, PostgreSQL 17, SSE + Socket.IO `/socratic` (`apps/api`).
- **Studio UI:** React 19, Vite 7, Tailwind CSS v4, KaTeX (`trust: false`) (`apps/web`).
