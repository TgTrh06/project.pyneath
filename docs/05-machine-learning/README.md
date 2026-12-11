# 05 — Pyneath Assistance and Machine Learning

Kiến trúc AI/ML vận hành của Pyneath kết hợp **Beeknoee API** (`https://platform.beeknoee.com/v1`, fallback OpenRouter/OpenAI) cho RAG Chat & Task DAG Decomposition với cụm tính toán neuro-symbolic trong `services/agent-service/` (**LangGraph** State-Graph, **Empirical Bayes** Calibrator và **Google OR-Tools CP-SAT** Scheduler).

- [AI Product Spec](ai-product-spec.md)
- [Output Contracts](ai-output-contracts.md)
- [Evaluation](ai-evaluation.md)
- [Safety Policy](ai-safety-policy.md)
- [Prompt Registry](prompt-registry.md)
- [Cost and Limits](ai-cost-and-limits.md)

`ml/` và `services/inference-service/` là các thư mục thử nghiệm fine-tuning/suy luận cục bộ độc lập, không tham gia runtime production Docker/Railway/Vercel.
