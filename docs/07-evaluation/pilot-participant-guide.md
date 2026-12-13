# Hướng dẫn Tham gia Đánh giá Thử nghiệm — Pyneath Pilot Study (Tầng 3)

Cảm ơn bạn đã tham gia thử nghiệm **Pyneath** — hệ thống quản lý dự án & tối ưu lịch làm việc cá nhân theo hướng *Neuro-Symbolic Multi-Agent*. Thời gian trải nghiệm dự kiến: **5–7 ngày** (hoặc khởi tạo nhanh dữ liệu làm việc mất ~15–20 phút để kiểm chứng đủ luồng).

- **Đường dẫn ứng dụng:** <https://pyneath.vercel.app> (API: `https://api-production-f39495da.up.railway.app`)
- **Đường dẫn khảo sát ẩn (chỉ dành cho người tham gia Pilot):** <https://pyneath.vercel.app/#survey>
- **Đường dẫn khởi tạo nhanh dữ liệu (tùy chọn):** <https://pyneath.vercel.app/#workspace-init>
- **Nguyên tắc bảo mật & ẩn danh:** Mã định danh nghiên cứu của bạn được băm ẩn danh một chiều (`P-XXXXXXXX`). Phiếu xuất dữ liệu cho khóa luận **không bao gồm email, mật khẩu hay nội dung công việc/tài liệu riêng của bạn**.

---

## Quy trình 5 Bước Trải nghiệm Chuẩn

1. **Đăng ký tài khoản thử nghiệm (`#register`):** Tạo tài khoản cá nhân và xác nhận múi giờ (`Asia/Ho_Chi_Minh`).
2. **Khởi tạo không gian nhanh (`#workspace-init`):**
   - Mở đường dẫn <https://pyneath.vercel.app/#workspace-init>, bấm nút **"Khởi tạo dữ liệu làm việc"** để hệ thống tạo sẵn 3 dự án khởi đầu (dạng sổ tay Notepad trên `#projects`), tài liệu đính kèm, 2 thói quen cố định (`07:30`, `21:30`), 3 khối lịch trong ngày và 12 phiên tập trung lịch sử 7 ngày (hoặc tự tạo dự án thật của riêng bạn).
3. **Chạy Trợ lý Marten & Kiểm chứng đề xuất lịch (`#assistant`):**
   - Chọn dự án và nhập yêu cầu (ví dụ: *"Hãy chia nhỏ việc cần làm và xếp lịch giữ nguyên thói quen sáng giúp mình"*).
   - Có thể mở mục **"Chi tiết xử lý AI (6 bước)"** để quan sát Execution Trace chạy trực tiếp (*Supervisor → RAG Decomposer → Empirical Bayes → OR-Tools CP-SAT → Coach → Critic*).
   - Bấm **"Áp dụng ngay"** để lưu vào **Lịch ngày (`#planner`)**, hoặc thử bấm **"Hoàn tác"** để kiểm tra khả năng hoàn tác tức thời.
4. **Thực thi tối thiểu 2–4 phiên tập trung (`#return` / `#planner`):**
   - Mở một công việc trên **Hôm nay** hoặc **Lịch ngày**, chạy bộ đếm tập trung, ghi nhận gián đoạn (nếu có) và *Ghi chú tiếp nối* cuối phiên.
   - Mở **Nhìn lại (`#dashboard`)** để xem biểu đồ *Ước lượng thực tế* và *Nhịp tập trung theo giờ* cập nhật theo dữ liệu của bạn.
5. **Điền Phiếu Khảo sát SUS & NASA-TLX (`#survey`):**
   - Truy cập trực tiếp <https://pyneath.vercel.app/#survey>, chọn vai trò của bạn, trả lời 10 câu **SUS**, kéo 6 thanh **NASA-TLX**, rồi bấm **"Gửi đánh giá Pilot"**.
