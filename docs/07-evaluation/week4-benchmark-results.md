# Kết quả Thực nghiệm Khoa học Tuần 4 (Tầng 1 & Tầng 2)

> Tài liệu này được sinh tự động và tái lập hoàn toàn từ mã nguồn trong `services/agent-service/benchmarks/` để làm dữ liệu định lượng cho **Chương 5 — Khóa luận Tốt nghiệp Pyneath**.

---

## 1. Tầng 1 — Hybrid RAG & Task DAG Decomposition Benchmark

- **Quy mô tập kiểm thử:** 32 tài liệu đề cương/đặc tả tiếng Việt (`320` đoạn văn bản, `64` truy vấn đánh giá có gắn nhãn).
- **DAG Validity Rate (LangGraph + Critic Verifier):** **100.00%**
- **Requirement Coverage (Phủ đầu mục trọng tâm vào DAG):** **51.56%**

| Phương pháp Truy xuất | Recall@5 (%) | MRR | Độ trễ truy vấn TB |
| --- | ---: | ---: | ---: |
| Sparse-only (BM25 / FTS) | 86.46% | 1.0000 | 0.640 ms |
| Dense-only (Cosine Vector) | 80.73% | 1.0000 | 1.750 ms |
| Hybrid RRF (k=60) | 82.94% | 1.0000 | 2.349 ms |

---

## 2. Tầng 2 — Multi-Agent & Scheduling Ablation Simulation (14 ngày × 3 Persona)

- **Thiết lập mô phỏng:** 14 ngày làm việc liên tiếp trên 3 nhóm persona (sinh viên ước lượng thiếu ~42%, lập trình viên hay gián đoạn 2.2 lần/phiên, người làm đa deadline kèm 2 Habit cứng cố định `09:00` & `16:30` và 1 họp cố định `10:00–10:45`).

| Cấu hình Hệ thống | Constraint Violation Rate (%) | Time Estimation MAPE (%) | Deadline Miss Rate (%) | Task Completion Rate (%) | Độ xáo trộn Re-plan TB | Solver Latency TB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 — Static Manual / Greedy | 100.00% | 29.69% | 21.43% | 100.00% | 9.7 p | 0.07 ms |
| B2 — Single-Pass Heuristic Wrapper | 100.00% | 29.65% | 22.86% | 100.00% | 21.1 p | 0.08 ms |
| B3 — Multi-Agent w/o Bayes & CP-SAT | 0.00% | 29.69% | 22.14% | 100.00% | 35.8 p | 0.21 ms |
| Pyneath — Pyneath (Full Neuro-Symbolic System) | 0.00% | 10.69% | 1.43% | 100.00% | 4.9 p | 287.87 ms |

### Kết luận Định lượng Chính
- **Ràng buộc Cứng (`NoOverlap` + `Hard Habits` + `DAG Order`):** `Pyneath` đạt **0.00%** vi phạm ràng buộc nhờ bộ giải **OR-Tools CP-SAT** kết hợp vòng kiểm chứng **Critic** so với `B1` (thủ công) và `B2` (LLM 1 lượt heuristic).
- **Sai số Thời gian (`MAPE`):** Mô hình **Empirical Bayes Shrinkage** hội tụ nhanh từ dữ liệu phiên Pomodoro thật, giảm sâu `MAPE` so với ước lượng thô ở `B1`/`B2`/`B3`.
- **Hạn chế Trễ hạn (`Deadline Miss Rate`):** Việc hiệu chỉnh thời lượng thực kết hợp tối ưu độ ưu tiên giúp kéo giảm tỉ lệ trễ hạn đồng thời giữ độ xáo trộn lịch khi tái lập lịch ở mức kiểm soát được.
