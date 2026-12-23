# Verune · C1 vòng 2 — Logo chữ

Ba bản khám phá serif đương đại. **Người dùng đã chọn B · Vững vàng** làm hướng chính; board và ảnh giữ trạng thái lúc so sánh. Logo chính là chữ Verune, không có biểu tượng rời đi kèm. Bộ này thay đề xuất biểu tượng vòng 1 trong `../verune-identity`.

- `review.html`: board responsive, dùng font chú thích Be Vietnam Pro đã có trong repository.
- `verune-{a,b,c}-wordmark.svg`: sáu chữ vẽ bằng path vector, tự chứa, không cần font để hiển thị.
- `verune-{a,b,c}-v.svg`: path chữ V trích nguyên từ wordmark tương ứng; đổi viewBox để có khoảng trống favicon, không vẽ một biểu tượng V khác.
- `lettering-source.json`: đường nét và tham số ba phương án; SVG chứa vị trí/biến đổi của từng chữ để chỉnh sửa trực tiếp.
- `shortlist.png`, `review-desktop.png`, `review-mobile.png`, `concept-*.png`: bản xem và ứng dụng.
- `favicon-{a,b,c}-{16,24,32,48}.png`: ảnh Chromium tại kích thước thật, nền Forest và chữ sáng.

Logo dùng `currentColor`. Khi dùng qua thẻ `<img>`, màu của trang không tự truyền vào SVG; bước tích hợp sau duyệt cần inline SVG hoặc xuất màu tường minh. Không có JavaScript, nguồn ảnh hay tham chiếu font trong SVG. Các chữ tự vẽ, không chuyển outline từ font thương mại hoặc thêm thư viện/font mới.

Đây là bản chọn hướng, chưa phải bộ nhận diện cuối hoặc tài nguyên ứng dụng. Sau duyệt sẽ cân chỉnh quang học, khung trống, kích thước tối thiểu và các bản màu tích hợp. P07 C2 đã tích hợp B vào sản phẩm và favicon runtime; package/namespace, domain và cloud giữ nguyên định danh kỹ thuật. Board giữ làm lịch sử lựa chọn.
