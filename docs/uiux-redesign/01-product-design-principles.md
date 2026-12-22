# 01 · Nguyên tắc thiết kế sản phẩm

[Trở về kế hoạch](00-master-plan.md) · [Nhật ký quyết định](09-decision-log.md)

## Ưu tiên khi có đánh đổi

| Thứ tự | Nguyên tắc | Cách áp dụng khi thiết kế |
|---|---|---|
| 1 | Giảm sai sót | Cho xem số gốc, số đối chiếu, độ lệch, đơn vị và căn cứ trước quyết định. Báo rõ điều chưa biết. |
| 2 | Tăng hiệu suất | Đưa việc cần xử lý lên đầu, giữ bộ lọc khi quay lại, cho phép xác nhận nhóm ít rủi ro. |
| 3 | Dễ làm quen | Dùng động từ cụ thể, hướng dẫn ngay tại dữ liệu trống và cho phép dùng chuột hoặc bàn phím. |
| 4 | Mang bản sắc riêng | Dùng màu xanh thông, nền giấy, chữ thương hiệu và nét thực vật ở nơi người dùng dừng đọc. |

Ví dụ khi hai giá trị 132.000 ₫ xuất hiện ở hai dòng hàng, tốc độ mở chứng từ đứng sau độ chính xác. Nếu chưa nối được cảnh báo với đúng dòng, mở bản gốc và cho biết người dùng cần đối chiếu thủ công.

## Mỗi vai trò có một câu hỏi chính

- **Nhà cung cấp** cần biết hồ sơ đã được nhận hay chưa, thiếu gì và gửi bổ sung ở đâu. Tách việc cần phản hồi khỏi thông báo tiến độ.
- **Kế toán** cần biết hồ sơ nào quan trọng nhất, lệch ở đâu và cần làm gì để trình duyệt. Giữ cả bằng chứng và hành động trong tầm nhìn.
- **Admin trong Phê duyệt** cần biết rủi ro, căn cứ, ai đã trình và quyết định nào hợp lệ.
- **Admin trong Quản trị** cần truy được nguyên nhân, cấu hình liên quan và lịch sử. Thay đổi không gian không đổi danh tính người thao tác.

## Ba thông tin độc lập

| Câu hỏi | Dữ liệu | Cách hiển thị khi thiếu |
|---|---|---|
| Máy đọc có chắc không? | Độ tin cậy, trường đã xác nhận, giá trị đã sửa | “Chưa có độ tin cậy” và đường mở tệp |
| Giá trị có khớp không? | Đối chiếu đơn hàng, phiếu nhập, hóa đơn, chính sách và cảnh báo | “Chưa đủ dữ liệu đối chiếu” và nguồn còn thiếu nếu biết |
| Căn cứ ở đâu? | Tài liệu, phiên bản, trang, vùng đã kiểm chứng hoặc trường XML | “Chưa xác định được vị trí. Mở bản gốc để kiểm tra.” |

Ví dụ một trường có OCR 96% vẫn có thể lệch giá 10%. Khi người dùng xác nhận, giữ nguyên độ tin cậy máy đã trả về và thêm thông tin người xác nhận. Khi họ sửa, hiển thị cả giá trị cũ và giá trị mới cho người được phép. Trạng thái chờ, lỗi, thiếu nguồn và đã đạt phải phân biệt được khi bỏ màu.

## Cách viết trong sản phẩm

| Ngữ cảnh | Nhãn đề xuất | Chi tiết khi cần |
|---|---|---|
| Hàng đợi | Chứng từ cần xử lý | “3 hồ sơ có rủi ro cao” chỉ khi có số liệu tương ứng |
| Nhận dạng | Kiểm tra số tiền | Độ tin cậy trích xuất, nguồn, trang và ngưỡng |
| Đối chiếu | Đối chiếu ba chứng từ | Đơn đặt hàng (PO), phiếu nhập kho (GRN), hóa đơn |
| Hành động nội bộ | Trình duyệt, Trả về kế toán, Duyệt ngoại lệ | Tên trường, lý do, người nhận, hệ quả |
| Trao đổi bên ngoài | Yêu cầu bổ sung, Gửi phản hồi | Nêu tài liệu thiếu và cách bổ sung |
| Xác minh | Đang xác minh thông tin | Chỉ người nội bộ được phép mới thấy cờ rủi ro và bằng chứng liên quan |
| Hoàn thành | Đã duyệt | Giữ trạng thái thanh toán ngoài phạm vi |

Viết ngày theo ngữ cảnh tiếng Việt, kèm giờ khi cần phân biệt sự kiện cùng ngày. Giữ số 0 đầu của mã, dấu âm, đơn vị, phiên bản và độ chính xác khi trình bày. Không rút gọn tiền trong khu vực ra quyết định. Giữ hỗ trợ tùy chọn ngôn ngữ hiện có. Các tiêu đề thương hiệu và câu chữ trong tài liệu là nội dung mẫu.

## Đo trải nghiệm

Đề xuất thử trên cùng bộ hồ sơ ở giao diện hiện có và giao diện dự kiến. Dùng dữ liệu cô lập và ghi lại từng tác vụ trong buổi thử. Không cần thêm thu thập dữ liệu sử dụng vào sản phẩm để thực hiện phép so sánh này.

| Tác vụ | Quan sát đầu tiên | Đánh giá tiếp theo |
|---|---|---|
| Tìm đơn giá sai | Đúng tệp, dòng, đơn vị và chênh lệch | Thời gian tìm bằng chứng, số lần chuyển màn hình |
| Xác nhận ba trường và sửa một trường | Số trường được tính sửa, cảnh báo còn lại | Số thao tác, khả năng hoàn thành bằng bàn phím |
| Nộp hai hóa đơn kèm một tệp mơ hồ | Không có tệp ghép nhầm hoặc thất lạc | Người dùng có tìm được bộ cần sửa mà không nộp lại bộ thành công? |
| Trả hồ sơ về kế toán | Đúng người nhận và đúng phạm vi hiển thị | Người nhận có hiểu việc tiếp theo không? |

Ghi kết quả theo thiết bị và vai trò. Chưa có số liệu chuẩn để hứa mức cải thiện tốc độ. Lỗi quyết định sai hoặc hiển thị sai bằng chứng phải được xử lý trước khi tối ưu thời gian.
