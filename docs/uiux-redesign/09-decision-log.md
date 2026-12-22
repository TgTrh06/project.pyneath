# 09 · Nhật ký quyết định

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Lộ trình](07-implementation-roadmap.md) · [Tiêu chí nghiệm thu](08-acceptance-criteria.md)

Các lựa chọn dưới đây ghi theo câu trả lời của người dùng. Cột cuối nối từng lựa chọn với giai đoạn và ca kiểm tra chính. Màu, kích thước, thời lượng, tên API, cơ chế lưu trữ và câu chữ minh họa vẫn là đề xuất trừ phần đã nêu rõ.

## 28 quyết định về sản phẩm

| Câu | Chọn | Quyết định và phạm vi | Kiểm chứng |
|---|---|---|---|
| Q01 | A | Botanical Enterprise là định hướng chủ đạo, lấy thiên nhiên làm chất liệu nhận diện. | P01 · AC01 |
| Q02 | B | Phục vụ doanh nghiệp vừa và lớn tại Việt Nam có quy trình phân công và duyệt. | P02 · AC04 |
| Q03 | C | Thiết kế lại toàn diện UI/UX. Giữ dữ liệu, quyền và nền tảng nghiệp vụ, mở rộng các luồng đã chọn ở các câu sau. | P09 · AC25–AC26 |
| Q04 | D → B → A → C | Ưu tiên quyết định đúng, hiệu suất, dễ học rồi cảm nhận cao cấp. | P03 · AC06–AC08 |
| Q05 | C | Toàn bộ sản phẩm gồm website, xác thực, nghiệp vụ và demo. | P07 · AC21–AC22 |
| Q06 | B | Có nhận diện riêng, tiết chế trong nghiệp vụ. | P01 · AC02 |
| Q07 | D | Trang đầu theo vai trò. Nhà cung cấp thấy việc phản hồi, kế toán thấy hàng đợi, Admin thấy tổng quan kiểm soát. | P02 · AC04 |
| Q08 | C | Sidebar thích ứng, tự thu trong chi tiết, người dùng có thể thay đổi và quay lại. | P02 · AC04 |
| Q09 | A | Deep Forest, xanh thông đậm, trắng ngà và vàng đồng. | P01 · AC01–AC02 |
| Q10 | C | Refined Hybrid, serif cho thương hiệu, sans-serif cho nghiệp vụ, chữ đơn cách cho mã. | P01 · AC02 |
| Q11 | D | Adaptive Density, mật độ theo tác vụ và tùy chỉnh tại bảng. | P08 · AC24 |
| Q12 | D | Hybrid Workspace, chứng từ gốc cạnh ngoại lệ, liên kết bằng chứng hai chiều khi có căn cứ. | P03 · AC07–AC08 |
| Q13 | C | Minh bạch theo ngữ cảnh, phân biệt dữ liệu và vị trí đáng tin cậy. Có thể lập kế hoạch sửa backend. | P03 · AC08 |
| Q14 | C | Smart Review, xác nhận riêng trường quan trọng, theo nhóm cho trường ít rủi ro, phân biệt sửa với xác nhận. | P04 · AC09–AC10 |
| Q15 | C | Risk-Based Approval, chặn rủi ro bắt buộc và cho phép trình ngoại lệ đủ căn cứ. | P04 · AC11–AC12 |
| Q16 | C | Contextual Decision, trả kế toán, xác minh, từ chối, duyệt thông thường hoặc ngoại lệ theo điều kiện. | P05 · AC13–AC15 |
| Q17 | D | Giữ ba vai trò. Tách không gian Admin thành Phê duyệt và Quản trị, cùng danh tính. | P02 · AC05 |
| Q18 | C | Smart Upload, xem trước và sửa nhóm tệp trước khi chính thức nộp. | P06 · AC16 |
| Q19 | C | Action Center + Timeline cho nhà cung cấp, ưu tiên yêu cầu đang chờ và mốc thật. | P06 · AC19 |
| Q20 | C | Bằng chứng đính kèm trao đổi giữ phiên bản. Đổi chứng từ nguồn tạo phiên bản mới và đối chiếu lại. | P06 · AC19–AC20 |
| Q21 | D | Premium Product Experience, trang giới thiệu kết hợp nhận diện, minh họa sản phẩm và quy trình tương tác. | P07 · AC21–AC22 |
| Q22 | C | Progressive Onboarding, đăng ký nhanh và hướng dẫn trong tổ chức thật theo tiến độ. | P07 · AC21 |
| Q23 | C | Refined Minimalism, phân tầng bằng chữ, khoảng trắng và đường kẻ, hạn chế khối lồng nhau. | P01 · AC02 |
| Q24 | D | Contextual Motion, chuyển động theo mục đích, hỗ trợ giảm chuyển động. | P01 · AC03 |
| Q25 | C | Task-Based Responsive, ưu tiên nghiệp vụ sâu trên máy tính, nộp, phản hồi, theo dõi và duyệt trên mobile. | P09 · AC26 |
| Q26 | C | Forest Graphite cho giao diện tối, giữ màu tài liệu gốc. | P01 · AC01 |
| Q27 | B | Professional Productivity, tìm nhanh, phím tắt, bộ lọc đã lưu, tùy chỉnh bảng và phục hồi ngữ cảnh. | P08 · AC23–AC24 |
| Q28 | C | Bổ sung thiết lập thủ công cho kế toán và Admin bên cạnh Smart Upload. Nhà cung cấp dùng Smart Upload. | P06 · AC17 |

## Phạm vi được phép

**Q29 · A.** Duyệt tạo bộ 10 tệp Markdown tại `docs/uiux-redesign/` gồm phân tích kỹ thuật, lộ trình và tiêu chí nghiệm thu. Việc lựa chọn hướng sản phẩm không cấp quyền triển khai, cài gói, chạy migration, thay đổi dịch vụ hoặc phát hành.

## Quyết định bổ sung

### Q30 · A · Bắt buộc kế toán trình hồ sơ khớp hoàn toàn

**O1 đã chốt.** Khi khớp hoàn toàn và đủ điều kiện, hồ sơ ở “Sẵn sàng trình”. Kế toán hoặc Admin được bấm “Trình duyệt”. Sau khi máy chủ ghi nhận người trình, thời điểm và phiên bản, hồ sơ mới vào “Chờ duyệt” để Admin quyết định. Admin có thể phê duyệt trực tiếp khi đủ điều kiện mà không cần trình trước. Kiểm chứng ở P04, AC12 và AC25.

[Bộ máy đối chiếu](../../services/agent-service/app/reconciliation/reconciliation_engine.py) hiện có thể trả `proposed_approval` ngay khi khớp. [Mẫu S1 và S6](../../apps/api/src/modules/reconciliation/infrastructure/agent-client.ts) và [bài thử S6](../../tests/e2e/reconciliation-live.spec.ts) cần được đối chiếu khi triển khai. Giữ nguyên quyết định đã kết thúc. Cách xử lý hồ sơ cũ thiếu người trình được đề xuất trong [kiến trúc kỹ thuật](06-technical-architecture.md).

### Q31 · A · Một Admin có thể xác minh và phê duyệt

**Đã chốt phần trách nhiệm của O2.** Một Admin có thể thực hiện cả hai bước trên cùng hồ sơ. Ghi căn cứ, lý do và kết luận xác minh, đánh giá lại điều kiện, sau đó người có quyền chủ động quyết định. Lịch sử tách hai sự kiện. Không bắt buộc Admin thứ hai. P02.1 thay thế giới hạn này, cho phép tự duyệt khi đủ điều kiện. Kiểm chứng ở P05, AC05 và AC14.

### Q32 · B · Chính sách cân bằng theo ma trận sai lệch

**O2 đã chốt cùng Q31.** Kế toán trình thường khi khớp hoặc mọi chênh lệch đều trong dung sai, kể cả đúng ngưỡng. Vượt dung sai cần căn cứ, lý do và chính sách cho phép trình ngoại lệ. Khi lượng vượt thực nhận ngoài dung sai, cần giải trình. Chưa hoàn tất rà soát OCR bắt buộc, thiếu chứng từ bắt buộc hoặc còn rủi ro chưa xác minh thì chặn cả hai đường. Việc ghi lý do không gỡ chặn. Xem [ma trận F04](04-user-flows.md) và kiểm chứng ở P04–P05, AC11–AC14.

### Q33 · C · Ngưỡng doanh nghiệp kết hợp tùy chọn cá nhân

**O3 đã chốt.** Admin quy định ngưỡng bắt buộc. Người dùng có thể tăng mức nhắc riêng. Trường thấp hơn ngưỡng doanh nghiệp phải rà soát. Gợi ý bổ sung không chặn trình. Áp dụng [phân nhóm trường tại F03](04-user-flows.md) và tính tỷ lệ từ số trường hiện khác kết quả trích xuất ban đầu trên tổng trường có cơ sở so sánh trong cùng phiên bản. Hoàn nguyên giảm số trường sửa, lịch sử vẫn được giữ. Thiếu cơ sở thì hiện “Chưa đủ dữ liệu”. Kiểm chứng ở P04, AC09–AC10.

### Q34 · B · Nộp phần hợp lệ, giữ phần còn lại trong Bản nháp

**Đã chốt cách nộp một phần lô của O4.** Người dùng chủ động xác nhận nhóm hợp lệ muốn nộp. Bộ chưa hoàn thiện, bộ hợp lệ chưa chọn và tệp được xác nhận giữ riêng tiếp tục nằm trong nháp. Khi quay lại, người dùng chỉ cần xử lý phần còn lại. Đối soát kết quả từng nhóm để tránh nộp lặp. Xem [luồng F02](04-user-flows.md) và kiểm chứng ở P06, AC16–AC18.

### Q35 · B · Lưu bản nháp 7 ngày từ lần chỉnh sửa cuối

**Đã chốt thời hạn của O4.** Tự động lưu nháp và tệp chưa nộp. Mỗi lần chỉnh sửa hợp lệ được lưu sẽ tính lại hạn 7 ngày. Chỉ xem không gia hạn. Hiện cảnh báo trong ứng dụng trước 48 giờ. Kết quả xem trước có hiệu lực 30 phút, hết hạn thì kiểm tra lại mà vẫn giữ nháp còn hạn. Yêu cầu xác nhận khi chủ động xóa. Chỉ dọn tệp tạm không còn được tham chiếu. Hồ sơ đã nộp và bằng chứng đã gửi giữ vòng đời riêng. Kiểm chứng tại P06, AC16 và AC18.

### Q36 · B · Kế thừa có chọn lọc khi nộp lại

**O4 đã chốt.** Người nộp thay nguồn đã đổi, xác nhận nguồn còn hiệu lực và chỉ giữ PO, GRN khi liên kết còn hợp lệ. Nếu nội dung hóa đơn thay đổi, phải thay XML và cung cấp PDF tương ứng khi bắt buộc. Bằng chứng giải trình giữ trong lịch sử trao đổi.

Kế toán và Admin có thể so sánh hai phiên bản. Chạy lại OCR cho tài liệu thay đổi cần OCR, đối chiếu toàn bộ phiên mới và kiểm tra lại rủi ro. Xác nhận, lần trình và quyết định cũ chỉ thuộc lịch sử. Xem [F06](04-user-flows.md), [M05, M07, M10, M12](05-screen-specifications.md) và [AC20](08-acceptance-criteria.md) tại P06.

## Điều chỉnh thị giác P01 đã duyệt sau bản chạy đầu tiên

| Câu | Lựa chọn | Hướng đã chốt |
|---|---|---|
| P01-M1 | 1A | Forest & Ink, sidebar xanh thông và nút chính đen mực. |
| P01-M2 | 2C | Không gian nghiệp vụ chủ yếu trung tính, màu ưu tiên truyền đạt trạng thái. |
| P01-M3 | 3A | Badge thành công xanh lá nổi bật, cả khi phần lớn hồ sơ thành công. Giữ nhãn riêng cho đã khớp và đã phê duyệt. |
| P01-M4 | 4B | Một KPI màu thương hiệu, các KPI còn lại trung tính. |
| P01-M5 | 5A | Chờ phê duyệt dùng xanh lam xám nhẹ kèm đồng hồ. |
| P01-M6 | 6A | Nút chính ngà sáng, chữ tối trong Dark Mode. |

Người dùng duyệt chỉnh P01, kiểm thử và chụp ảnh so sánh, sau đó dừng để đánh giá. Phạm vi gồm màu dùng chung, badge chờ duyệt và thành công, Hàng đợi kế toán, tài liệu thiết kế và nhật ký. Các lựa chọn này cập nhật cách áp dụng Q09 và Q26, giữ nguyên quy trình nghiệp vụ.

## Lịch sử P02 · Quy tắc đã được P02.1 thay thế

Người dùng đã duyệt P01 Forest & Ink và cho triển khai cả P02-A, P02-B, kiểm thử, chụp ảnh rồi dừng để đánh giá.

- **Q07, Q08, Q17** dùng điểm vào theo vai trò, thanh bên thích ứng và hai không gian của cùng một Admin. Tại P02, trang đầu Admin ưu tiên danh sách phê duyệt. P02.1 chuyển sang Quản trị lần đầu và nhớ không gian. Tổng quan chỉ số nằm trong Quản trị.
- **AC05** so sánh tài khoản hiện tại với `proposedBy`. Tại P02, người trình bị chặn duyệt. P02.1 thay thế quy tắc này bằng tự duyệt có điều kiện và ghi nhận hình thức quyết định. Vẫn có thể từ chối kèm lý do theo quy tắc hiện hành. `submittedBy` chỉ xác định người nộp tệp. Nhật ký quyết định mới ghi riêng việc người quyết định cũng là người nộp.
- **Q30–Q32** tiếp tục theo lộ trình nghiệp vụ. P02 chưa bắt buộc mọi hồ sơ có đề xuất của kế toán và chưa triển khai ma trận sai lệch hoặc quy trình xác minh mới.

## Điểm kỹ thuật cần kiểm chứng khi triển khai

- **P01–P03** kiểm tra font tiếng Việt, độ tương phản trong bản render thực tế, định vị PDF nhiều trang và tọa độ tổng hợp. Chưa có phép thử trực quan trong đợt lập tài liệu.
- **P04–P06** đối chiếu quyền ở tất cả đường truy cập dữ liệu, kiểm tra hành vi tranh chấp, gián đoạn lưu tệp và tính tương thích của dữ liệu cũ.
- **P07–P09** xác minh khả năng ghi tiến độ thật, phạm vi lưu tùy chọn hiện có và thiết bị hỗ trợ chụp ảnh. Chưa có số liệu về hiệu suất sử dụng hoặc kết quả chứng nhận khả năng tiếp cận.
## P02.2 · Quyết định toolbar đã duyệt

Người dùng duyệt 1C, 2C, 3A, 4C, 5A, 6C, 7C, 8B, 9C, 10C, 11B, 12C và cho triển khai toàn bộ P02.2 với checkpoint. Các quy tắc hiện hành ở [đặc tả P02.2](12-p02.2-adaptive-toolbar.md). Thay cách tính Cần xử lý của P02.1 bằng phân loại theo vai trò và bằng chứng. Đang xử lý tự động được chuyển Đang chờ. Phê duyệt vẫn theo quyền P02.1. Mốc dưới 480 px là lựa chọn triển khai để giữ chỗ tìm kiếm và thao tác cảm ứng.


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.
