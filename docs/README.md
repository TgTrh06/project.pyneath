# Pyneath — Documentation Map

## Current Architecture & Direction

Pyneath là hệ thống quản lý năng suất cá nhân theo hướng **Neuro-Symbolic Multi-Agent** (Project DAG + Hybrid RAG, Time-block Planner & Habit Tracker tối ưu bằng **Empirical Bayes** + **Google OR-Tools CP-SAT** dưới sự điều phối của **LangGraph** và **Beeknoee API**), kết hợp nghi thức tập trung Focus Session & Co-working Camp/Pact riêng tư.

| Câu hỏi / Chủ đề | Tài liệu chính |
| --- | --- |
| Đề xuất khóa luận & mục tiêu sản phẩm? | [Foundation](00-foundation/README.md) · [Neuro-Symbolic Thesis Blueprint](00-foundation/thesis-proposal-neuro-symbolic.md) |
| Phác thảo nghiên cứu & đối tượng sử dụng? | [Research](01-research/README.md) · [MVP Scope](00-foundation/mvp-scope.md) · [PRD](02-product/prd.md) |
| Thiết kế giao diện & Design System? | [Design](03-design/README.md) · [Pyneath Design System](../design-system/pyneath/MASTER.md) |
| Kiến trúc hệ thống, CSDL & ADRs? | [Engineering](04-engineering/README.md) · [ADRs](04-engineering/adr/README.md) |
| Chính sách, hợp đồng & đánh giá AI/ML? | [AI & ML](05-machine-learning/README.md) |
| Bảo mật & quyền riêng tư dữ liệu? | [Security & Privacy](06-security-privacy/README.md) |
| Chiến lược kiểm thử & Benchmark thực nghiệm? | [Evaluation](07-evaluation/README.md) · [Week 4 Benchmark Results](07-evaluation/week4-benchmark-results.md) |
| Vận hành Docker, Railway, Vercel & CI/CD? | [Operations](08-operations/README.md) · [Deploy Guide](08-operations/docker-railway-vercel-deploy.md) |
| Kế hoạch phát hành & hỗ trợ? | [Release](09-release/README.md) |

## Reading rules

- Các quyết định kiến trúc lịch sử được lưu tại [04-engineering/adr/](04-engineering/adr/README.md); các tài liệu sprint/3D cũ đã được dọn gọn khỏi cây hiện hành và bảo toàn trong lịch sử Git.
- `ml/` và `services/inference-service/` là tài nguyên thử nghiệm cục bộ độc lập, không phải dependency của runtime production.
