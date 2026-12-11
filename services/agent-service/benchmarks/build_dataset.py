from __future__ import annotations

import json
from pathlib import Path

TOPIC_SEEDS = [
    ("Hệ thống Hỏi đáp Pháp luật dùng Hybrid RAG", "AI & NLP", "pgvector", "tìm kiếm lai ngữ nghĩa", "Luật sư trực tuyến", "Recall@5", "trích dẫn văn bản", "phân loại câu hỏi"),
    ("Phân tích Lỗi Mã nguồn Tự động bằng Graph Neural Network", "Software Engineering", "AST Graph", "biểu diễn cây cú pháp trừu tượng", "Phát hiện lỗ hổng C/C++", "F1-Score", "huấn luyện mô hình", "kiểm thử tĩnh"),
    ("Ứng dụng Lập lịch Bệnh viện với Google OR-Tools CP-SAT", "Optimization", "CP-SAT", "xếp ca trực bác sĩ ràng buộc cứng", "Khoa Cấp cứu", "Constraint Violation", "mô hình toán học", "giao diện trực quan"),
    ("Giám sát Giao thông Thông minh trên Thiết bị Biên Jetson", "Computer Vision", "YOLOv8 TensorRT", "nhận diện phương tiện thời gian thực", "Nút giao nội đô", "FPS & mAP", "tối ưu lượng tử hóa", "cảnh báo kẹt xe"),
    ("Nền tảng Cộng tác Tài liệu Thời gian thực với CRDT và WebSocket", "Distributed Systems", "Yjs CRDT", "đồng bộ trạng thái không xung đột", "Nhóm kỹ sư từ xa", "Convergence Latency", "xung đột chỉnh sửa", "socket server"),
    ("Chatbot Hỗ trợ Tâm lý Học đường Tích hợp Guardrails", "Responsible AI", "LlamaGuard", "kiểm duyệt nội dung an toàn", "Sinh viên đại học", "Safety Precision", "lọc phản hồi nhạy cảm", "bộ nhớ hội thoại"),
    ("Hệ thống Gợi ý Lộ trình Học tập Cá nhân hóa theo Tri thức", "EdTech", "Knowledge Tracing", "ước lượng xác suất nắm vững kiến thức", "Khóa học trực tuyến", "AUC-ROC", "đồ thị tiên quyết", "bài tập thích ứng"),
    ("Phát hiện Gian lận Giao dịch Tài chính Thời gian thực", "FinTech", "Kafka & XGBoost", "phát hiện bất thường luồng sự kiện", "Ngân hàng số", "Precision-Recall", "cân bằng dữ liệu lệch", "ngưỡng cảnh báo"),
    ("Nén Mô hình Ngôn ngữ Nhỏ cho Trợ lý Giọng nói Tiếng Việt", "Embedded AI", "LoRA & GGUF Q4", "suy luận ngoại tuyến độ trễ thấp", "Thiết bị di động", "Perplexity", "lượng tử hóa 4-bit", "tập lệnh tiếng Việt"),
    ("Công cụ Kiểm tra Quy hoạch Đô thị bằng Ảnh Vệ tinh Đa phổ", "GeoAI", "Sentinel-2 U-Net", "phân vùng sử dụng đất đa thời điểm", "Sở Tài nguyên", "IoU Score", "tiền xử lý ảnh", "bản đồ thay đổi"),
    ("Hệ thống Quản lý Kho Hàng Tự động với Định tuyến AMR", "Robotics", "A* Multi-Agent Path Finding", "tránh va chạm hành lang hẹp", "Trung tâm logistics", "Makespan", "bản đồ lưới 2D", "điều phối đội xe"),
    ("Trích xuất Thực thể Y khoa từ Hồ sơ Bệnh án Điện tử Tiếng Việt", "Medical NLP", "PhoBERT BiLSTM-CRF", "chuẩn hóa thuật ngữ lâm sàng", "Bệnh viện đa khoa", "Entity F1", "gán nhãn dữ liệu", "API tích hợp HIS"),
    ("Bộ công cụ Đo lường Hiệu năng Microservices với OpenTelemetry", "Observability", "OTel & Jaeger", "truy vết phân tán liên dịch vụ", "Hệ thống thương mại", "p99 Latency", "thu thập trace span", "bảng cảnh báo Grafana"),
    ("Hệ thống Xác thực Sinh trắc Khuôn mặt Chống Giả mạo Liveness", "Security", "Silent-Face Anti-Spoofing", "phát hiện ảnh in và phát lại màn hình", "Cổng kiểm soát ra vào", "ACER", "thu thập dữ liệu spoof", "tối ưu ngưỡng ROC"),
    ("Trình biên dịch Ngôn ngữ Miền (DSL) cho Quy trình Nghiệp vụ", "Compilers", "ANTLR4 & LLVM", "phân tích từ vựng và sinh mã trung gian", "Kỹ sư tự động hóa", "Compile Time", "bảng ký hiệu", "kiểm tra kiểu tĩnh"),
    ("Mô phỏng Mạng Điện Thông minh Cân bằng Tải Năng lượng Mặt trời", "Smart Grid", "MILP Solver", "tối ưu hóa phân phối pin lưu trữ", "Khu công nghiệp", "Cost Reduction", "dự báo phụ tải", "mô phỏng 24 giờ"),
    ("Ứng dụng Theo dõi Thói quen Học tập Kết hợp Pomodoro Telemetry", "Productivity", "Empirical Bayes", "hiệu chỉnh ước lượng thời gian thực", "Sinh viên CNTT", "MAPE (%)", "bảo vệ khung thói quen", "đồng hồ máy chủ"),
    ("Phân tích Cảm xúc Đánh giá Sản phẩm Sàn Thương mại Tiếng Việt", "NLP", "PhoBERT Aspect-Based", "trích xuất khía cạnh chất lượng và giá", "Nhà bán lẻ", "Macro-F1", "tách khía cạnh", "báo cáo trực quan"),
    ("Tường lửa Ứng dụng Web Thông minh Phát hiện Payload Bất thường", "Cybersecurity", "ModSecurity + Isolation Forest", "ngăn chặn tấn công SQLi và XSS mới", "Cổng API công cộng", "False Positive Rate", "trích xuất đặc trưng HTTP", "quy tắc chặn động"),
    ("Hệ thống Quản lý Dự án Kanban Tự động Phân rã DAG từ Đặc tả", "Project Tech", "LangGraph State-Graph", "chuyển tài liệu PDF thành đồ thị công việc", "Nhóm phát triển phần mềm", "DAG Validity Rate", "kiểm tra chu trình DFS", "duyệt Plan Diff"),
    ("Dự báo Nhu cầu Tiêu thụ Kho lạnh Bằng Chuỗi Thời gian Đa biến", "Supply Chain", "Temporal Fusion Transformer", "dự đoán theo mùa vụ và thời tiết", "Chuỗi thực phẩm", "RMSE & SMAPE", "tạo đặc trưng trễ", "đánh giá trượt cửa sổ"),
    ("Nền tảng Streaming Video Thích ứng Độ trễ Thấp qua WebRTC", "Multimedia", "Simulcast & SFU Mediasoup", "điều chỉnh bitrate theo băng thông", "Lớp học trực tuyến", "Packet Loss & Jitter", "chuyển lớp chất lượng", "giám sát WebRTC stats"),
    ("Cơ chế Đồng bộ Dữ liệu Ngoại tuyến (Offline-First) Cho Ứng dụng Hiện trường", "Mobile Systems", "SQLite WAL & Delta Sync", "đồng bộ từng phần khi có mạng", "Nhân viên bảo trì", "Sync Conflict Rate", "hàng đợi thao tác", "giao thức gộp bản ghi"),
    ("Phân tích Lỗi Tĩnh và Kiểm chứng Kiến trúc Modular Monolith TypeScript", "Software Architecture", "TS Compiler API", "kiểm tra ranh giới import giữa các module", "Đội ngũ backend NestJS", "Cycle-Free Rate", "luật schema access", "tích hợp CI pipeline"),
    ("Trợ lý Ôn thi Đại học Tạo Đề Thích ứng từ Ngân hàng Câu hỏi", "EdTech AI", "Item Response Theory", "chọn câu hỏi đúng độ khó thí sinh", "Trung tâm luyện thi", "Ability Convergence", "ma trận độ khó", "xuất đề PDF"),
    ("Hệ thống Nhận dạng Chữ viết Tay Hóa đơn Bán lẻ Tiếng Việt", "OCR", "PaddleOCR + Transformer", "tách trường tổng tiền và ngày mua", "Doanh nghiệp SME", "CER & WER", "cắt vùng văn bản", "hậu xử lý từ điển"),
    ("Bộ Cân bằng Tải Thông minh Cho Cụm Suy luận LLM Đa GPU", "MLOps", "vLLM Router", "định tuyến request theo độ dài KV-Cache", "Hạ tầng AI nội bộ", "TTFT & Throughput", "theo dõi hàng đợi GPU", "chuyển mạch dự phòng"),
    ("Ứng dụng Quản lý Tài chính Cá nhân Tự động Phân loại Giao dịch", "Personal FinTech", "FastText & Rules", "gắn nhãn chi tiêu theo mô tả ngân hàng", "Người đi làm trẻ", "Categorization Acc", "bộ luật từ khóa", "cảnh báo vượt ngân sách"),
    ("Mô hình Dự đoán Nguy cơ Rớt môn Sớm từ Nhật ký LMS", "Learning Analytics", "Random Forest + SHAP", "giải thích yếu tố chuyên cần và bài tập", "Phòng Đào tạo", "Recall Risk Group", "ẩn danh dữ liệu sinh viên", "trực quan hóa SHAP"),
    ("Hệ thống Tìm kiếm Ảnh Sản phẩm Thời trang Theo Mô tả Tự nhiên", "Multimodal AI", "CLIP Fine-tuned", "khớp vector chéo ảnh và văn bản", "Sàn thời trang", "Recall@10", "sinh cặp huấn luyện", "chỉ mục HNSW"),
    ("Công cụ Tự động Sinh Ca Kiểm thử API từ Đặc tả OpenAPI", "QA Automation", "Schema Fuzzer + Pytest", "kiểm thử biên hợp đồng dữ liệu nghiêm ngặt", "Đội ngũ kiểm thử", "Endpoint Coverage", "sinh dữ liệu biên", "báo cáo CI JUnit"),
    ("Hệ thống Điều phối Năng lượng Vi mô và Sạc Xe điện Thông minh", "CleanTech", "Convex Optimization", "tránh quá tải trạm biến áp giờ cao điểm", "Chung cư thông minh", "Peak Shaving (%)", "lập lịch sạc động", "bảng điều khiển web"),
]


def main() -> None:
    specs = []
    for idx, (title, domain, tech, concept_phrase, audience, metric, deliv1, deliv2) in enumerate(TOPIC_SEEDS, start=1):
        chunks = [
            f"Mục tiêu đề tài '{title}': Giải quyết bài toán thực tế cho {audience} thông qua kiến trúc lõi dùng {tech}. Trọng tâm là {concept_phrase} với độ tin cậy cao và đo lường bằng chỉ số {metric}.",
            f"Bối cảnh khảo sát và hạn chế của công cụ truyền thống cho {audience}: Các phần mềm cũ thường xử lý rời rạc, thiếu liên kết ngữ cảnh và không tự thích ứng theo dữ liệu vận hành thực tế.",
            f"Phân tích yêu cầu chức năng và dữ liệu đầu vào: Thu thập tài liệu đặc tả, làm sạch ngữ cảnh, thiết lập lược đồ lưu trữ phân tách quyền sở hữu theo tài khoản và đảm bảo cô lập dữ liệu.",
            f"Kiến trúc tổng thể hệ thống mô-đun: Chia tách rõ lớp trình diễn, tầng điều phối dịch vụ và bộ xử lý tính toán chuyên sâu để dễ bảo trì và mở rộng về sau.",
            f"Thiết kế thuật toán trung tâm: Xây dựng {deliv1} làm thành phần tính toán cốt lõi, tránh suy diễn cảm tính và áp dụng cơ chế kiểm chứng điều kiện biên nghiêm ngặt.",
            f"Quản lý chất lượng và xử lý ngoại lệ mạng: Khi dịch vụ suy luận gặp sự cố tạm thời hoặc quá tải, hệ thống tự động chuyển về nhánh dự phòng tất định an toàn.",
            f"Xây dựng tầng giao tiếp API và kiểm tra hợp đồng dữ liệu: Đóng gói mô-đun backend chuẩn hóa schema đầu vào/đầu ra, bổ sung {deliv2} và cơ chế khôi phục giao dịch nguyên tử.",
            f"Thiết kế kịch bản thực nghiệm và đánh giá định lượng: Thực hiện đối chứng giữa cấu hình cơ sở và hệ thống đầy đủ bằng chỉ số {metric}, ghi nhận độ trễ thực thi và tỉ lệ lỗi.",
            f"Phân tích bảo mật và quyền riêng tư dữ liệu cá nhân: Áp dụng xác thực phiên an toàn, kiểm soát CSRF và lọc cứng theo định danh tài khoản trước mọi truy vấn.",
            f"Triển khai giao diện và tài liệu hóa kết quả: Đảm bảo hiển thị trực quan trạng thái hoạt động, tích hợp kiểm thử tự động CI trước khi đóng gói sản phẩm bàn giao cho {audience}.",
        ]
        queries = [
            {
                "text": f"Triển khai {tech} để {concept_phrase} và đánh giá bằng {metric}",
                "relevant_chunk_indices": [0, 4, 7],
            },
            {
                "text": f"Xây dựng {deliv1}, {deliv2} và kiểm soát bảo mật giao dịch cho {audience}",
                "relevant_chunk_indices": [4, 6, 8, 9],
            },
        ]
        specs.append(
            {
                "id": f"spec-{idx:02d}",
                "title": title,
                "domain": domain,
                "chunks": chunks,
                "queries": queries,
                "expected_deliverables": [title[:28], tech.split()[0], deliv1, deliv2],
            }
        )

    out_path = Path(__file__).resolve().parent / "datasets" / "vn_academic_specs.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(specs, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {len(specs)} specifications -> {out_path}")


if __name__ == "__main__":
    main()
