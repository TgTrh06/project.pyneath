# Hướng dẫn Tham gia Đánh giá Thử nghiệm — Pyneath Pilot Study (Tầng 3)

Cảm ơn bạn đã tham gia thử nghiệm **Pyneath** — hệ thống quản lý dự án & tối ưu lịch làm việc tri thức theo hướng *Neuro-Symbolic Multi-Agent*. Thời gian trải nghiệm dự kiến: **5–7 ngày** (hoặc dùng ngay kịch bản mẫu chỉ mất ~15–20 phút để kiểm chứng đủ luồng).

- **Đường dẫn ứng dụng:** <https://pyneath.vercel.app> (API: `https://api-production-f39495da.up.railway.app`)
- **Nguyên tắc bảo mật & ẩn danh:** Mã định danh nghiên cứu của bạn được băm ẩn danh một chiều (`P-XXXXXXXX`). Phiếu xuất dữ liệu cho khóa luận **không bao gồm email, mật khẩu hay nội dung công việc/tài liệu riêng của bạn**.

---

## Quy trình 5 Bước Trải nghiệm Chuẩn

1. **Đăng ký tài khoản thử nghiệm (`#register`):** Tạo tài khoản cá nhân và xác nhận múi giờ (`Asia/Ho_Chi_Minh`).
2. **Khởi tạo không gian nhanh với *1-Click Demo Seed* (`#projects`):**
   - Trong không gian **Dự án & DAG**, bấm nút **"Nạp dữ liệu mẫu Khóa luận"** để hệ thống tạo sẵn Dự án đồ thị DAG 5 công việc, đặc tả RAG tiếng Việt, 2 thói quen bảo vệ cứng (`07:30`, `17:30`) và 12 phiên Pomodoro lịch sử 7 ngày (hoặc tự tạo dự án thật của riêng bạn).
3. **Chạy Multi-Agent Studio & Kiểm chứng Plan Diff (`#assistant`):**
   - Chọn dự án và nhập yêu cầu (ví dụ: *"Hãy tách các bước cần làm và sắp xếp lịch tối ưu né khung giờ thói quen giúp mình"*).
   - Quan sát **Execution Trace** 6 tác tử chạy trực tiếp (Supervisor → RAG Decomposer → Empirical Bayes → OR-Tools CP-SAT → Coach → Critic).
   - Bấm **"Approve 1 chạm"** để áp dụng vào Lịch Time-block (`#planner`), hoặc thử bấm **"Undo 1 chạm"** để kiểm tra khả năng hoàn tác tức thời.
4. **Thực thi tối thiểu 2–4 phiên Pomodoro (`#return` / `#planner`):**
   - Mở một công việc trên trang **Hôm nay** hoặc **Planner**, chạy bộ đếm tập trung, ghi nhận gián đoạn (nếu có) và *Context Handover Note* cuối phiên.
   - Mở **Phân tích Hiệu chỉnh (`#dashboard`)** để xem biểu đồ *Estimated vs Calibrated vs Actual* và đường cong năng lượng $E(h)$ cập nhật theo dữ liệu của bạn.
5. **Điền Phiếu Khảo sát SUS & NASA-TLX (`#dashboard`):**
   - Kéo xuống mục **"Thực nghiệm Tầng 3 (Pilot Study)"**, chọn vai trò của bạn, trả lời 10 câu **SUS**, kéo 6 thanh **NASA-TLX**, rồi bấm **"Gửi đánh giá Pilot"**.
