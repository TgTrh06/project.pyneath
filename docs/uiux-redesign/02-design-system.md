# 02 · Hệ thống thiết kế Forest & Ink

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Đặc tả màn hình](05-screen-specifications.md) · [Nghiệm thu](08-acceptance-criteria.md)

**Điều chỉnh P01 đã duyệt** là Forest & Ink, kế thừa sidebar Deep Forest và chế độ tối Forest Graphite, Refined Hybrid cho chữ và Refined Minimalism cho thành phần. Các mã màu, kích thước và thời lượng sau là điểm xuất phát để dựng thử. Kiểm tra ở cả hai chế độ trước khi dùng rộng rãi.

## Bảng màu theo mục đích

Dùng biến theo vai trò trong [index.css](../../apps/web/src/index.css). Duy trì các tên tương thích đến khi chuyển xong nơi sử dụng. Mọi thành phần cần cặp nền và chữ tương ứng, kể cả lớp nổi.

| Vai trò | Sáng | Tối | Cách dùng |
|---|---|---|---|
| Nền chung | `#F8F7F2` | `#121816` | Vùng làm việc |
| Thanh bên | `#102F28` | `#0B211B` | Tên tổ chức, điều hướng |
| Bề mặt | `#FFFFFF` | `#19211E` | Thông tin cần nhóm |
| Lớp nổi | `#FFFFFF` | `#222D28` | Menu, hộp thoại, bảng trượt |
| Đường phân cách | `#E2E5DE` | `#334139` | Phân đoạn trang trí |
| Chữ chính | `#222B27` | `#E9EFEB` | Nội dung, số tiền |
| Chữ phụ | `#5D6B63` | `#A6B5AD` | Giờ cập nhật, mô tả |
| Nút chính | `#252827` | `#EEEAE2` | Một hành động ưu tiên trong mỗi vùng |
| Chữ trên nút chính | `#FFFFFF` | `#121816` | Kiểm tra thêm khi rê chuột, nhấn và lấy nét |
| Nền chọn nghiệp vụ | `#ECEEED` | `#2B302E` | Bộ lọc, hover và vùng chọn trung tính |
| Chờ phê duyệt, chữ / nền | `#475D85 / #EDF1F8` | `#BCCDEB / #253146` | Biểu tượng đồng hồ và nhãn |
| Thành công, nền / chữ | `#15803D / #FFFFFF` | `#15803D / #FFFFFF` | Badge nổi bật kèm dấu kiểm |
| Vàng đồng | `#A58B58` | `#D3B77A` | Nét họa tiết, điểm nhấn thương hiệu |

**Kiểm tra số học sơ bộ.** Độ tương phản được tính từ độ chói tương đối sRGB của hai màu đặc theo tỷ số `(L sáng + 0,05) / (L tối + 0,05)`. Kết quả làm tròn hai chữ số, chưa bao gồm độ trong suốt hay nền chuyển màu.

| Cặp màu | Tỷ số | Quyết định thiết kế đề xuất |
|---|---:|---|
| Chữ chính trên nền chung sáng / tối | 13,57:1 / 15,42:1 | Dùng cho số và nội dung quan trọng |
| Chữ phụ trên nền chung sáng / bề mặt tối | 5,22:1 / 7,70:1 | Kiểm tra lại khi đổi nền |
| Chữ trên nút chính sáng / tối | 14,88:1 / 14,99:1 | Nút đen dùng chữ trắng ở chế độ sáng, nút ngà dùng chữ tối ở chế độ tối. |
| Chữ trên badge thành công | 5,02:1 | Áp dụng cho cả hai chủ đề. |
| Chữ trên badge chờ phê duyệt sáng / tối | 5,84:1 / 8,14:1 | Màu trạng thái độc lập với Primary. |
| Vàng đồng sáng trên nền giấy / thanh bên sáng | 3,04:1 / 4,41:1 | Dành cho trang trí. Chọn màu chữ khác cho nhãn nhỏ. |
| Đường phân cách trên bề mặt sáng / tối | 1,27:1 / 1,53:1 | Dùng màu viền riêng rõ hơn khi viền là dấu hiệu nhận biết ô nhập hoặc tiêu điểm. |

Mục tiêu nghiệm thu của dự án là WCAG 2.2 AA. Lấy tối thiểu 4,5:1 cho chữ thông thường và 3:1 cho chữ lớn cùng các dấu hiệu thị giác thiết yếu của điều khiển. Kiểm tra cả nền chọn, cảnh báo, trạng thái trỏ chuột và tiêu điểm. Kiểm tra số học riêng lẻ chưa chứng minh toàn bộ màn hình đạt mục tiêu.

## Phân bổ màu sau điều chỉnh P01

Theo các lựa chọn 1A, 2C, 3A, 4B, 5A, 6A, giữ một thẻ tổng KPI màu Forest cùng họa tiết vàng đồng. Các thẻ còn lại có nền trung tính, biểu tượng mang màu nghiệp vụ. Không dùng Primary để biểu đạt trạng thái chờ phê duyệt. Giữ màu thương hiệu trong logo và điều hướng.

Ngay cả khi phần lớn hồ sơ đã thành công, vẫn giữ badge xanh nổi bật theo lựa chọn 3A. Số lượng badge xanh có thể nhiều. Các nhãn phân biệt kết quả đối chiếu với quyết định phê duyệt, không thay đổi quy trình xử lý.

## Chữ và nhịp đọc

| Vị trí | Font dự kiến | Cỡ / độ đậm |
|---|---|---|
| Tiêu đề trang chủ, thương hiệu | Lora | 56–64 / 600 trên desktop, thu theo chiều rộng và độ dài câu |
| Lời chào và đăng nhập | Lora | 32–36 / 500 |
| Tiêu đề nghiệp vụ | Be Vietnam Pro | 24–28 / 600 |
| Tiêu đề nhóm | Be Vietnam Pro | 16–18 / 600 |
| Nội dung, điều hướng, bảng | Be Vietnam Pro | 14–16 / 400–500 |
| Mã hóa đơn, mã hồ sơ | IBM Plex Mono | 13–14 / 500 |
| Chú thích phụ | Be Vietnam Pro | 12–13 / 400 |

Giữ Be Vietnam Pro hiện có. Trước khi bổ sung Lora hoặc IBM Plex Mono, kiểm tra giấy phép phân phối, dấu tiếng Việt và độ rộng thực tế. Dự phòng serif, sans-serif và monospace theo vai trò. Thử “Đề xuất xử lý ngoại lệ”, “Nguyễn Thị Ánh”, “0000128”, “−1.234.567.890 ₫”. Căn phải tiền và dùng `tabular-nums`. Cho phép xuống dòng khi phóng to.

## Quy tắc thành phần

Kế thừa [thư viện dùng chung](../../apps/web/src/shared/components/ui) và Radix. Dùng nét mảnh nhất quán từ bộ icon đang có. Giữ tên truy cập cho nút chỉ có biểu tượng. Tránh dùng hình trang trí làm nhãn.

| Thành phần | Cấu tạo và hành vi |
|---|---|
| Nút và trường nhập | Bo 8 px, ô nhập cao khởi điểm 40–44 px. Nhãn luôn thấy, lỗi sát trường. Khi gửi, chặn nhấn lặp và thông báo đang xử lý. |
| Danh sách, bảng, tab | Kẻ ngang, tiêu đề cột và thứ tự sắp xếp rõ. Tab chọn có gạch chân hoặc nền và trạng thái cho trình đọc màn hình. |
| Thẻ và hộp thoại | Thẻ bo 12 px khi cần nhóm. Hộp thoại bo 16 px, đưa tiêu điểm vào nội dung và trả về nút gọi sau khi đóng. |
| Menu và bảng trượt | Menu bo 10 px. Dùng bảng trượt trên màn hình hẹp. Escape đóng lớp trên cùng và giữ giá trị đang nhập. |
| Phản hồi | Khung chờ giữ kích thước, lỗi có đường thử lại. Thông báo tạm thời bổ sung cho trạng thái bền trên trang. |
| Chứng từ | Giữ màu PDF, ảnh, chữ ký và dấu. Nền ngoài tài liệu đổi theo chủ đề. Khung chọn có nhãn, viền và vùng trong đủ rõ để đọc được số. |

Nhịp cơ sở 4 px. Dùng 4–8 cho chi tiết gần nhau, 12–16 cho nhóm trường, 24–32 cho vùng nội dung, 48 cho phần lớn và 80–120 cho trang giới thiệu rộng. Giảm khoảng cách trước khi giảm cỡ chữ.

| Mật độ | Chiều cao dòng khởi điểm | Mặc định |
|---|---:|---|
| Thoáng | 72 px | Hồ sơ mới, nộp chứng từ |
| Tiêu chuẩn | 48 px | Hàng đợi, phê duyệt, cài đặt |
| Thu gọn | 36 px | Chi tiết dòng hàng và nhật ký trên desktop |

Chiều cao tăng khi chữ xuống dòng hoặc cần vùng chạm lớn. Ghi nhớ theo người dùng và bảng, ưu tiên lựa chọn đã lưu. Màn hình hẹp có thể chuyển thành danh sách có nhãn.

## Trạng thái, chuyển động và minh họa

- **Đã khớp**, **đạt dung sai** và **đã phê duyệt** dùng badge xanh lá đậm kèm dấu kiểm và giữ nhãn nghiệp vụ riêng. **Chờ phê duyệt** dùng badge xanh lam xám nhẹ kèm đồng hồ. **Cần xác nhận** dùng biểu tượng rà soát. **Sai lệch** hiện mức chênh. **Cần xác minh** có dấu cảnh báo và điều kiện còn thiếu. **Đang xử lý**, **đã hiệu chỉnh**, **chưa kiểm tra** có nhãn riêng. Dùng màu phụ trợ khác nhau, kiểm tra cả hai chủ đề.
- Trên trang công khai, dùng một mô típ cành thông và đường nối tài liệu. Minh họa nét mảnh phù hợp với chào mừng, trống, hoàn tất, lỗi quyền và không tìm thấy. Giữ bảng nghiệp vụ yên tĩnh.
- Tận dụng [thiết lập Motion](../../apps/web/src/shared/lib/motion.ts). Dự kiến 100–150 ms cho phản hồi nút, 160–220 ms cho menu, tab và sidebar, tối đa khoảng 250 ms cho phản hồi hoàn tất. Không khóa thao tác theo thời lượng.
- Khi bật giảm chuyển động, thay cuộn mượt, phóng và chuyển cảnh bằng thay đổi tức thời có tiêu điểm và nhãn. Trạng thái xử lý lấy từ sự kiện thật. Nếu chưa có phần trăm thì dùng tên bước.
- Giữ ba lựa chọn Sáng, Tối, Theo hệ thống của [theme.ts](../../apps/web/src/shared/theme/theme.ts). Đổi chủ đề giữa lúc sửa không xóa dữ liệu hay đổi tài liệu đang chọn.
## Bảng dữ liệu P02.1

Nhà cung cấp tối đa hai dòng có dấu ba chấm. Hóa đơn, trạng thái và rủi ro một dòng. Tooltip bằng chuột và focus cho dữ liệu rút gọn, điện thoại xem đầy đủ trong chi tiết. Giữ số 0 đầu. Ưu tiên chiều rộng cho trạng thái và rủi ro, chuyển bố cục theo container khi hẹp. KPI Admin có thể lọc danh sách, trạng thái chi tiết dùng hộp chọn để tiết kiệm chiều cao trên điện thoại.
## Toolbar danh sách P02.2

[Thiết kế và quy tắc](12-p02.2-adaptive-toolbar.md) thay hai hàng lọc bằng một hàng. Underline tabs, badge nhỏ trung tính và màu nhấn theo công việc. Dropdown ngay sau tab cuối, tìm kiếm căn phải. Vùng dưới 480 px dùng dropdown và search lấp khoảng trống. Vùng rộng hơn đo từng thành phần để co tab theo ưu tiên. Giữ focus và từ khóa khi sidebar đổi kích thước. Số 0 ẩn badge, đang tải hiện dấu chờ.


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.

## Nhận diện Verune đã duyệt ở P07

Logo hiện hành đã duyệt là **VERUNE B · Đằm chắc**, serif mềm viết hoa bằng outline SVG, không đặt biểu tượng riêng bên cạnh. Hai E dùng cùng master; sidebar thu gọn và favicon dùng chính xác cùng path V. Wordmark nhỏ nhất đề xuất 128 px, khoảng trống ≥¼ chiều cao chữ; giữ tỷ lệ. Tên trong câu văn vẫn **Verune**. Dòng mô tả Invoice & Document Reconciliation và chữ ký by Pyneath giữ vai trò phụ. [Nguồn vector đã duyệt](evidence/verune-uppercase-b-vector/verune-b-wordmark.svg), [quy tắc tài nguyên](evidence/verune-uppercase-b-vector/README.md), [bản tích hợp](25-p07-wordmark-integration.md). B · Vững vàng trước đó giữ làm lịch sử.

P07 giữ Forest & Ink/Graphite và component. Tiêu đề tiếng Việt P07 dùng token `font-verune-display` (Cambria, Times New Roman, Liberation Serif, serif) từ font hệ thống; đã phát hiện Georgia/Times trộn glyph dấu không đều trên Windows nên không dùng stack đó cho tiêu đề P07. Logo không phụ thuộc font; nội dung vẫn Be Vietnam Pro. Không thêm dependency/font.
