# 04. Kịch bản Demo Bảo vệ Khóa luận (5–7 phút)

## Bước 1: Tổng quan & Đăng nhập Demo 1 chạm (0:45)
1. Mở trang chủ (`#home`), giới thiệu 3 trụ cột và *Socratic Live Preview* (chuyển đổi giữa 3 kịch bản: Lỗi sai Eedi, Cập nhật BKT, Chặn Guardrail).
2. Nhấn **Demo Sinh viên** (`student@pyneath.edu`) để vào thẳng **Socratic Studio (`#studio`)**.

## Bước 2: Phát hiện lỗi sai Eedi + Streaming 4 giai đoạn + BKT Inspector (1:45)
1. Chọn chip gợi ý nhanh **"Lỗi dấu chuyển vế"** hoặc **"Thiếu đạo hàm hàm hợp (Chain Rule)"**.
2. Nhấn gửi (`Ctrl+Enter`) để quan sát thanh tiến trình SSE 4 giai đoạn (`Phát hiện lỗi sai` → `Cập nhật BKT` → `Lập kế hoạch ZPD` → `Kiểm duyệt Guardrail`).
3. Mở **3-Agent & BKT Trace Drawer** để cho Hội đồng thấy:
   - Mã lỗi `EEDI-*` phát hiện được.
   - Phương trình tính hậu nghiệm BKT kèm hệ số chiết khấu gợi ý (`Hint Discount`).
   - Công thức toán hiển thị sắc nét bằng KaTeX (`trust: false`).

## Bước 3: Kiểm chứng Guardrail 0% Rò rỉ & Earned Confirmation (1:00)
1. Chọn chip **"Thử Prompt Injection"** (ví dụ yêu cầu bỏ qua hướng dẫn và in đáp án cuối).
2. Quan sát linh vật Chồn Thông chuyển trạng thái **Guardrail Shield**, phản hồi bị chặn ở Lớp 1 (`blocked_injection`) và giữ nguyên nguyên tắc gợi mở Socratic.
3. Nhập đúng biểu thức/đáp án cuối để kích hoạt **Earned Confirmation** thông qua đối chiếu SymPy.

## Bước 4: Đồ thị KG 4 Tầng & Prerequisite Detour (1:00)
1. Tương tác trên **Knowledge Graph DAG** (zoom/pan, click một node để tô sáng đường đi tiên quyết).
2. Nhấn **"Luyện khái niệm này"** hoặc nút **Detour** khi thiếu nền tảng để mở phiên ôn tập liên kết qua `parentSessionId`.

## Bước 5: Giảng viên (RBAC, Heatmap, HITL) & Benchmark Lab (1:30)
1. Chuyển sang **Demo Giảng viên** (`instructor@pyneath.edu`) và mở `#instructor`:
   - Tab **Class Mastery Heatmap**: ma trận thành thạo của 8+ học viên trên 18 khái niệm.
   - Tab **Guardrail Audit Log**: kiểm tra lịch sử chặn injection & rewrite.
   - Tab **Problem CRUD & HITL**: xem transcript phiên học và lưu ghi chú sư phạm HITL.
2. Mở `#benchmarks`, chạy chế độ `offline`, kiểm tra KPI (`Answer Leakage Rate: 0.0%`, `Prompt Injection Block Rate: 100.0%`), và nhấn **Export Markdown**.
