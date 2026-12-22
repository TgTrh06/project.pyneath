# P03 · Hybrid Reconciliation Workspace

Người dùng duyệt phương án A, gồm frontend, backend, Python, pdfjs-dist, checkpoint, kiểm thử, cập nhật Master Plan và ảnh so sánh. Dừng sau bàn giao để đánh giá.

## Kết quả triển khai

- Workspace dùng chung cho Kế toán và Admin. Hai cột mặc định 55/45, giới hạn 30–70%, điều chỉnh bằng kéo hoặc phím mũi tên, Home, End. Nhấn đúp khôi phục. Màn hình dưới 1000 px chuyển vùng, giữ trạng thái tài liệu và trường. Có mở rộng không gian và thanh hành động cố định.
- Giữ các tab OCR, Trao đổi và Quyết định Admin để bảo toàn tác vụ hiện có. Bên trong kết quả có Cần xử lý và Tất cả, cảnh báo rủi ro, sai lệch, nguồn và bảng PO/GRN/hóa đơn. Đây là cách tổ chức thực tế thay cho việc thay toàn bộ inspector bằng ba tab mới.
- Bảng dòng hàng hiển thị số lượng đặt, nhận, hóa đơn, giá, tỷ lệ chênh lệch và các dòng chưa ghép. Dữ liệu thiếu giữ dấu gạch. Điểm AI không còn chiếm cột chính.
- Hàng đợi nội bộ có số tiền nullable và lý do từ P02.2. KPI kế toán bấm để lọc. Trạng thái, số hóa đơn và quy tắc tên nhà cung cấp kế thừa P02.1.
- Giữ truy vấn, bộ lọc, tập mã hồ sơ, vị trí cuộn và tiêu điểm theo tài khoản/tổ chức/vai trò trong sessionStorage. Quay lại bằng nút trong hồ sơ tải lại danh sách. Hồ sơ rời bộ lọc có thông báo và tiêu điểm chuyển về dòng kế tiếp hoặc tiêu đề.
- Bộ điều hướng trước/sau chỉ xuất hiện khi có tập kết quả đã mở. Nháp OCR sống qua chuyển tab inspector. Rời hồ sơ có xác nhận bỏ thay đổi hoặc ở lại, đóng trang có cảnh báo trình duyệt. Người dùng lưu bằng thao tác OCR hiện có.

## Bằng chứng và PDF

pdfjs-dist 6.5.438 được tải động, worker đóng gói nội bộ. Đọc số trang từ PDF thật, render một trang tại một thời điểm, thu phóng, vừa rộng, toàn màn hình khi trình duyệt hỗ trợ, mở bản gốc luôn có sẵn. Màu tài liệu giữ nguyên trên hai chủ đề.

OcrBoundingBox có source, coordinateSpace, rotation và mapping tùy chọn. Python gắn measured cho vùng đo được, synthetic cho khung dự phòng. Chỉ ghép trường khi chuỗi khớp chính xác và duy nhất. Hai vị trí hoặc hai trường cùng giá trị được coi mơ hồ.

Web chỉ tô vùng measured, unique, normalized-top-left, rotation bằng 0, tọa độ hợp lệ, trang đã render và cùng chiều xoay. Dữ liệu cũ thiếu metadata, vùng quay, dữ liệu tổng hợp hoặc nhiều kết quả đều mở nguồn và giải thích giới hạn. Không suy tọa độ từ confidence. Không chạy lại OCR lịch sử.

Chọn nguồn trong sai lệch mở tài liệu duy nhất tương ứng. Khi có nhiều tài liệu, người dùng chọn trên thanh tài liệu. PDF/XML không được trộn metadata của hai tệp. Hiệu chỉnh hiện có nhắm hóa đơn chính được ghi rõ bằng tên truy cập của form. Rà soát theo từng tài liệu/trường và cách ghi nhận xác nhận thuộc P04.

API danh sách tái sử dụng bằng chứng đã tải theo lô ở P02.2 để thêm invoiceTotalVnd nullable. Không thêm truy vấn chi tiết từng hồ sơ. Currency chưa có căn cứ trong dữ liệu tổng hợp được trả null. Không migration, thay chính sách dung sai, quyền phê duyệt hoặc lịch sử.

## Điểm kiểm chứng

AC06 liên quan quay lại danh sách và dòng rời bộ lọc. AC07 kiểm PDF hai trang thật, thu phóng, resize bằng phím và chuyển vùng điện thoại. AC08 kiểm synthetic, legacy, tọa độ ngoài biên, mapping mơ hồ và nguồn XML tách biệt.

Fixture trình duyệt là bộ dữ liệu xác định lấy tình huống S2 và vùng cần xem của S4, dùng PDF hai trang được tạo riêng. Đây là API mô phỏng. Kiểm thử Python dùng mẫu sinh thật của dịch vụ. Chưa chứng minh OCR trực tiếp của toàn bộ stack trên S2/S4 trong môi trường triển khai.

## Bàn giao

Xem [checkpoint](13-p03-checkpoint.md). Ảnh, trang compare và nhật ký nằm trong .openai/p03. Ảnh trước của Kế toán được khôi phục từ ba tệp gốc trong Git do lần chụp ban đầu lỗi phiên mô phỏng. Admin và những kích thước không có ảnh trước được ghi là chỉ có ảnh sau. Không gán ảnh hàng đợi làm ảnh trước của chi tiết.

Giới hạn môi trường gồm thiếu cơ sở dữ liệu PostgreSQL thử nghiệm và một ca OCR cần Tesseract bản địa bị bỏ qua. Bundle frontend vẫn có cảnh báo kích thước, PDF module và worker tách riêng. Axe là kiểm tra tự động trong phạm vi đã chạy, chưa phải chứng nhận WCAG toàn ứng dụng hay đánh giá trên thiết bị vật lý.
