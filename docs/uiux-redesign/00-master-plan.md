# Verune · Kế hoạch thiết kế lại UI/UX

**Trạng thái hiện hành:** P01–P06 đã phát hành; P06 qua PR28 (`0d69030`). P07 qua PR29 đã merge develop `5674d81`, CI/CD staging và smoke12/12 đạt; chưa phát hành production. Sau đánh giá, người dùng duyệt logo **VERUNE B · Đằm chắc** viết hoa serif mềm và favicon V, tích hợp trên `feat/verune-wordmark`, kiểm thử, ảnh so sánh và draft PR develop; **chưa merge/deploy bản logo mới**. Các đoạn bàn giao giai đoạn trước bên dưới là lịch sử; xem [checkpoint23](23-p07-checkpoint.md), [bàn giao nhận diện](25-p07-wordmark-integration.md) và [ảnh trước/sau](evidence/verune-wordmark-integration/compare.html).

**P02.2 đã triển khai để đánh giá.** [Toolbar thích ứng](12-p02.2-adaptive-toolbar.md) dùng chung ba vai trò với badge theo tìm kiếm và phân loại công việc theo quyền. [Checkpoint tiếp tục](11-p02.2-checkpoint.md) lưu kết quả và bằng chứng.

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

Verune giúp doanh nghiệp vừa và lớn tại Việt Nam nhận ra sai lệch giữa hóa đơn, đơn đặt hàng và phiếu nhập kho trước khi phê duyệt. Mục tiêu quan trọng nhất là giúp người xử lý quyết định đúng và giải thích được quyết định đó. Tiếp theo là tốc độ, sự dễ dàng khi làm quen và cảm nhận thương hiệu.

**Phạm vi đã duyệt ở Q29 là lập mười tài liệu kế hoạch.** Bản này đối chiếu mã tại `1a48839`. Các luồng đích, ví dụ, cấu trúc dữ liệu mới và tiêu chí kiểm thử dưới đây mô tả công việc dự kiến. Chưa kiểm chứng giao diện bằng bản chạy. Việc sửa phần mềm, cài gói, di chuyển dữ liệu và phát hành nằm ngoài lần duyệt này.

## Trải nghiệm đã chọn

- **Nhận diện.** Forest & Ink giữ xanh thông ở thương hiệu, dùng nút đen mực trong chế độ sáng và ngà sáng trong chế độ tối. Không gian nghiệp vụ ưu tiên nền trung tính, chờ phê duyệt xanh lam xám nhẹ và thành công xanh lá nổi bật. Forest Graphite dành cho giao diện tối. Giữ nguyên màu chứng từ gốc trong cả hai chế độ.
- **Tiếp nhận.** Người dùng kiểm tra nhóm tệp trong Smart Upload, chọn các bộ hợp lệ để nộp và giữ phần còn lại trong Bản nháp. Kế toán và Admin còn có thể thiết lập nhà cung cấp, đơn hàng và phiếu nhập trước khi tải tệp.
- **Bản nháp.** Tự động lưu khi nội dung thay đổi. Giữ nháp và tệp chưa nộp 7 ngày từ lần chỉnh sửa hợp lệ cuối, cảnh báo trong ứng dụng trước 48 giờ. Kết quả xem trước có hiệu lực 30 phút.
- **Nộp lại (Q36).** Nhà cung cấp thay tệp đã đổi và xác nhận các nguồn còn hợp lệ. Kế toán và Admin xem phần thay đổi giữa hai phiên bản. Verune đối chiếu lại toàn bộ hồ sơ và kiểm tra lại rủi ro trước khi kế toán trình lại.
- **Đối chiếu.** Hybrid Workspace đặt bằng chứng cạnh sai lệch. Smart Review phân biệt xác nhận đúng với sửa giá trị. Chỉ khoanh vùng khi xác định được vị trí thực.
- **Rà soát OCR.** Ngưỡng doanh nghiệp quyết định trường bắt buộc kiểm tra. Người dùng có thể tăng mức nhắc nhở riêng. Tỷ lệ hiệu chỉnh chỉ tính trường hiện còn khác giá trị máy đọc ban đầu trong cùng phiên bản.
- **Trình duyệt.** Kế toán trình thường khi hồ sơ khớp hoặc nằm trong dung sai. Vượt dung sai cần căn cứ và chính sách cho phép trình ngoại lệ. Thiếu chứng từ bắt buộc, chưa hoàn tất rà soát OCR hoặc còn rủi ro chưa xác minh thì chặn cả hai đường trình.
- **Quyết định.** Chỉ sau khi kế toán hoặc Admin trình thành công, hồ sơ đủ điều kiện mới vào “Chờ duyệt”. Admin được tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện; xác minh căn cứ và quyết định là hai thao tác riêng.

## Một hồ sơ đi qua Verune

Ví dụ minh họa dùng đơn giá đặt hàng 120.000 ₫, hóa đơn 132.000 ₫, dung sai 3%. Đây là số liệu giả định cho thiết kế và kiểm thử.

| Người dùng | Việc cần làm | Dấu hiệu thành công |
|---|---|---|
| Nhà cung cấp | Tải hóa đơn và phiếu giao hàng, kiểm tra nhóm tệp trước khi nộp | Tệp chưa ghép nằm riêng. Mỗi bộ có kết quả tiếp nhận riêng. |
| Kế toán | Xem đơn giá và bằng chứng cạnh nhau | Thấy chênh lệch +10%. Xác nhận OCR đúng vẫn giữ cảnh báo vượt dung sai. |
| Kế toán và nhà cung cấp | Trao đổi để bổ sung căn cứ điều chỉnh giá | Phụ lục hiện trong trao đổi. Hóa đơn thay thế tạo phiên bản mới. |
| Admin trong Phê duyệt | Xem lý do, căn cứ và điều kiện còn thiếu | Có thể trả nội bộ hoặc quyết định ngoại lệ khi đủ điều kiện. |
| Admin trong Quản trị | Kiểm tra cấu hình và lịch sử | Truy được ai đã làm gì, trên phiên bản nào. Chuyển không gian vẫn là cùng tài khoản. |

## Phạm vi và cách đọc

| Tài liệu | Quyết định được làm rõ |
|---|---|
| [01 · Nguyên tắc sản phẩm](01-product-design-principles.md) | Ưu tiên trải nghiệm, từ ngữ, cách đo và giới hạn |
| [02 · Hệ thống thiết kế](02-design-system.md) | Forest & Ink, Forest Graphite, chữ, màu, chuyển động, mật độ và thành phần |
| [03 · Kiến trúc thông tin](03-information-architecture.md) | Vai trò, địa chỉ màn hình, hai không gian Admin, thiết bị và điều hướng |
| [04 · Luồng người dùng](04-user-flows.md) | Hai cách nộp, rà soát, duyệt, xác minh, giải trình và phiên bản |
| [05 · Đặc tả màn hình](05-screen-specifications.md) | Nội dung đầu tiên, hành động chính, trạng thái lỗi và thao tác trên màn hình nhỏ |
| [06 · Kiến trúc kỹ thuật](06-technical-architecture.md) | Đối chiếu hiện trạng với hợp đồng, lưu trữ và thay đổi dữ liệu dự kiến |
| [07 · Lộ trình](07-implementation-roadmap.md) | Chín giai đoạn, phụ thuộc, phạm vi thay đổi và cách quay lui |
| [08 · Tiêu chí nghiệm thu](08-acceptance-criteria.md) | Ca kiểm thử theo luồng, thiết bị, quyền và bộ mẫu S1–S6 |
| [09 · Nhật ký quyết định](09-decision-log.md) | Q01–Q28, phạm vi Q29, quy tắc Q30–Q36 và các điểm kỹ thuật cần kiểm chứng |

## Thứ tự thực hiện đề xuất

1. **P01–P02** đặt nền tảng thị giác, điều hướng và trạng thái theo vai trò. Kiểm chứng trên một hàng đợi thực tế trước khi nhân rộng.
2. **P03** dùng một hồ sơ kế toán để kiểm chứng khả năng đọc số tiền, tìm sai lệch và mở bằng chứng, kể cả khi thiếu tọa độ.
3. **P04–P05** nối rà soát từng trường với chính sách gửi duyệt và hành động của Admin. Kiểm tra quy tắc ở máy chủ trước khi mở thao tác mới.
4. **P06** hoàn thiện nộp tự động, thiết lập thủ công nội bộ, theo dõi từng bộ và giải trình. Giữ lịch sử khi thay thế chứng từ.
5. **P07–P08** hoàn thiện trang công khai, đăng ký, demo, hướng dẫn trong ứng dụng và công cụ tăng tốc.
6. **P09** kiểm chứng xuyên vai trò, sáng tối, thiết bị, bàn phím và dữ liệu cũ. Mỗi giai đoạn vẫn có kiểm thử riêng.

**Mốc kiểm chứng đầu tiên** là đi từ danh sách đã lọc đến một sai lệch và quay lại đúng vị trí. Có thể đánh giá chất lượng trải nghiệm này trước khi thay đổi quy trình duyệt.

## Giới hạn và trạng thái kế hoạch

- Giữ ba vai trò, liên kết cũ, quyền truy cập theo tổ chức và nhà cung cấp. Phê duyệt và Quản trị là hai cách tổ chức công việc của Admin.
- Giữ dữ liệu gốc, lịch sử và phân tách môi trường demo. Không đưa dữ liệu mẫu vào tổ chức thật. Trạng thái đã duyệt không xác nhận thanh toán.
- Đã ghi nhận [các quyết định đến Q36](09-decision-log.md). Các phương án kỹ thuật cần được kiểm chứng theo từng giai đoạn.
- Khi đề nghị thực hiện, cần nêu rõ phạm vi, tệp, giả định, kiểm thử và rủi ro của phần được đề nghị theo quy định dự án. Phát hành và thay đổi production cần ủy quyền riêng.


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.

Đợt đồng bộ mã lên develop và kiểm chứng CI có [checkpoint riêng](15-develop-publish-checkpoint.md), bổ sung kiểm thử stack thật và các sửa lỗi phát hiện khi rà soát. Không mở rộng sang P04 hoặc chạy CD thủ công trong đợt này.

CI/CD liên tục được triển khai trong đợt riêng đã duyệt, xem [checkpoint 16](16-continuous-cicd-checkpoint.md) và [tài liệu vận hành](../03-cicd-and-operations.md). Kiểm chứng staging tự động, sau đó bàn giao draft PR phát hành main; người dùng tự merge để kích hoạt production.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.


## P05 · Bản triển khai để đánh giá

P04 đã được duyệt trên staging và phát hành production qua PR #23, merge `c8e0c58`. P05 được duyệt toàn bộ A trên `feat/contextual-decision`. Xem [đặc tả và lựa chọn kỹ thuật](20-p05-contextual-decision.md), [checkpoint](19-p05-checkpoint.md), [ảnh so sánh](evidence/contextual-decision/compare.html). Admin giữ toàn quyền nội bộ, kể cả tự duyệt và duyệt trực tiếp khi đủ điều kiện. AC14 đã chỉnh tương ứng. Bàn giao draft PR vào develop, chưa merge hoặc deploy P05.


## P06 · Smart Upload và giải trình để đánh giá

P05 đã được duyệt trên staging và phát hành production qua PR #25 (`4284d0c`). Người dùng duyệt toàn bộ P06 trên `feat/smart-upload`, tiếp nối develop `709c38f`. [Đặc tả triển khai và kiểm chứng](22-p06-smart-upload.md), [checkpoint](21-p06-checkpoint.md) và [44 ảnh so sánh](evidence/smart-upload/compare.html) là bản hiện hành. Gồm nháp máy chủ 7 ngày, xem trước 30 phút, nộp một phần có receipt bền vững, Action Center/lịch sử chia sẻ, bằng chứng riêng nguồn, kế thừa có chọn lọc và so sánh phiên. Admin giữ toàn quyền đã duyệt, kể cả tự duyệt/direct approval khi đủ điều kiện. Bàn giao draft PR vào develop; chưa merge hay deploy P06.

## P07 · Verune — Bản triển khai để đánh giá

P06 đã phát hành qua [PR #28](https://github.com/TgTrh06/project.pyneath/pull/28), Merge commit `0d69030`; CI/CD production thành công, smoke 14/14. Đây là cập nhật phát hành thay cho giới hạn bàn giao P06 ở đoạn lịch sử trên.

Người dùng duyệt [kế hoạch P07](24-p07-verune-onboarding.md): Verune — Invoice & Document Reconciliation, by Pyneath; giữ Forest & Ink. C1 ban đầu chọn B · Vững vàng, tùy biến V và r/e; các board cũ giữ làm lịch sử. Landing, đăng ký hai bước, onboarding theo dữ liệu thật và demo đã triển khai, được duyệt qua PR29 lên staging. Sau đó người dùng chọn và duyệt vector **VERUNE B · Đằm chắc**, serif mềm viết hoa, favicon cùng path V. Bản tích hợp mới dùng `feat/verune-wordmark`, kiểm thử và [ảnh so sánh](evidence/verune-wordmark-integration/compare.html), bàn giao draft PR develop rồi dừng. Không tự merge hoặc deploy. Tên trong câu văn vẫn Verune; định danh kỹ thuật/hạ tầng và dữ liệu cũ giữ nguyên. Xem [checkpoint23](23-p07-checkpoint.md) và [bàn giao25](25-p07-wordmark-integration.md).
