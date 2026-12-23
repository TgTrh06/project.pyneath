# 08 · Tiêu chí nghiệm thu và kế hoạch kiểm thử

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Đặc tả](05-screen-specifications.md) · [Lộ trình](07-implementation-roadmap.md) · [Điểm mở](09-decision-log.md)

**Đây là các ca dự kiến, chưa phải báo cáo chạy thử.** Với mỗi lần chạy, ghi bản mã, dữ liệu cô lập, vai trò, thiết bị, kết quả thực tế, bằng chứng và tình trạng Đạt / Lỗi / Chưa chạy / Bị chặn.

## Ma trận theo hành vi

| Mã | Pha · màn hình | Thiết lập và thao tác | Kết quả bắt buộc |
|---|---|---|---|
| AC01 | P01 · toàn bộ | Mở mẫu bảng, form, menu và hộp thoại ở Sáng, Tối, Theo hệ thống. Đổi hệ điều hành và tải lại. | Đúng lựa chọn đã lưu. Chế độ hệ thống phản hồi thay đổi. Không mất nháp, tiền, dấu tiếng Việt, số 0 đầu hoặc màu gốc chứng từ. |
| AC02 | P01 · M04–M06 | Đổi ba mật độ, phóng to, dùng tên nhà cung cấp dài, tiền âm và mã dài. | Chữ và đơn vị đọc đủ, số cùng cột căn phải. Kiểm tra tương phản theo tài liệu 02. Trạng thái vẫn hiểu khi bỏ màu. |
| AC03 | P01 · toàn bộ | Bật và tắt giảm chuyển động, đi qua dialog, menu, lỗi nhập và thông báo bằng bàn phím. | Focus luôn thấy, quay về đúng điểm khi đóng. Không phụ thuộc animation. Lỗi và kết quả được thông báo cho công cụ hỗ trợ. |
| AC04 | P02 · toàn bộ | Đăng nhập ba vai trò, mở địa chỉ cũ, vào chi tiết, quay lại, đổi chiều màn hình. | Đúng điểm vào và quyền. Thanh bên thu gọn, có thể mở lại và phục hồi lựa chọn. Không lộ nội dung trước khi xác định phiên. |
| AC05 | P02 · M07–M09 | Admin chuyển Phê duyệt ↔ Quản trị, thử tự duyệt hồ sơ đã trình. Thử vai trò khác vào liên kết nội bộ. | Giữ danh tính. Được tự duyệt khi đủ điều kiện, xác nhận và ghi nhật ký. Máy chủ từ chối truy cập ngoài quyền ngay cả khi gọi trực tiếp. |
| AC06 | P03 · M04 | Lọc hồ sơ rủi ro, mở dòng giữa, xử lý và trở lại khi dòng vẫn có hoặc đã rời danh sách. | Khôi phục bộ lọc, trang và tiêu điểm hoặc chọn dòng hợp lệ kế tiếp. Không còn dữ liệu thì có chỉ dẫn. |
| AC07 | P03 · M05 | Dùng tệp nhiều trang và ảnh có vùng thật. Chọn trường rồi chọn lại vùng, kéo và chỉnh tỷ lệ cột bằng phím. | Đúng tài liệu, trang, vùng và trường sau thu phóng. Đổi tab trên màn hình hẹp giữ lựa chọn. |
| AC08 | P03 · M05 | Dùng vị trí tổng hợp, thiếu tọa độ, hai số giống nhau, PDF chưa vẽ đúng trang và XML. | Không khoanh vùng suy đoán. Cho đọc tệp gốc hoặc xem trường XML. Kết quả thiếu không được gắn nhãn đã đạt. |
| AC09 | P04 · M06, M09 | Q33 với 20 trường so sánh được. Xác nhận 3 trường đúng, sửa 1, lưu lặp, sửa thêm trường thứ hai, hoàn nguyên một trường. Thử bộ thiếu cơ sở tính. | Lần lượt 0%, 5%, 5%, 10%, 5%. Lưu lặp không nhân đôi sự kiện. Giữ lịch sử hoàn nguyên. Thiếu cơ sở thì hiện “Chưa đủ dữ liệu”, không tính vào trung bình như 0%. |
| AC10 | P04 · M04–M06, M08, M14 | Kiểm tra quy tắc Q33 theo bảng dưới. Hai tệp cùng tên trường, sửa tệp thứ hai. Thử xác nhận nhóm chứa trường quan trọng hoặc có cảnh báo, rồi thử lỗi đánh giá lại. | Tệp đầu giữ nguyên, việc còn lại vẫn chờ. Nhóm sai bị từ chối, lỗi không báo hoàn tất. Giữ nháp khi có thể thử lại. Xác nhận OCR không xóa cảnh báo nghiệp vụ. |
| AC11 | P04–P05 · M05–M07 | Đặt đơn giá 100.000 ₫, dung sai 3%. Thử 102.999, 103.000 và 103.001 ₫ khi mọi điều kiện khác đạt. Thử thêm tổng tiền vượt ngưỡng riêng, lượng vượt thực nhận, thiếu chứng từ, OCR chưa xác nhận và rủi ro chưa xác minh. Gọi thẳng API trình và duyệt. | Theo Q32, hai giá đầu cho kế toán trình thường. Giá cuối và trường hợp tổng vượt ngưỡng không được trình thường. Ngoại lệ cần chính sách cho phép, lý do và căn cứ. Lượng vượt thực nhận ngoài dung sai cần giải trình. Còn điều kiện chặn thì không được trình hay duyệt bằng cả hai đường. |
| AC12 | P02.1 và P04 · M04–M07 | Thử kế toán quyết định trực tiếp, Admin trình, tự duyệt, duyệt trực tiếp và hồ sơ thiếu điều kiện. | Kế toán không được quyết định. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Chờ duyệt chỉ đếm lần trình hợp lệ. Không gán người trình cho kết quả máy. |
| AC13 | P05 · M07 | Trả nội bộ, bổ sung, trình lại, duyệt hoặc từ chối. Thử bỏ lý do với quyết định cần lý do. | Có lịch sử từng lần, đúng người nhận, không gửi ghi chú nội bộ ra ngoài. Không chấp nhận lý do không hợp lệ. |
| AC14 | P05 · M07–M09 | Trong tổ chức có một Admin, thử duyệt trước khi xác minh thay đổi tài khoản thụ hưởng. Admin ghi căn cứ, lý do và kết luận rồi đánh giá lại. Trên các hồ sơ riêng, thử duyệt sau khi kế toán trình, tự duyệt sau khi chính Admin trình và duyệt trực tiếp khi chưa có lần trình. Đổi tài khoản sau xác minh rồi thử lại qua giao diện và API. | Khi đủ điều kiện, cùng Admin được xác minh và thực hiện cả ba hình thức duyệt trên từng hồ sơ tương ứng. Lưu xác minh không tự động phê duyệt. Nhật ký ghi riêng xác minh và quyết định, chỉ ghi người trình khi có lần trình thật. Giao diện và API chặn cả duyệt thường và duyệt ngoại lệ nếu chưa xác minh, kết luận hết hiệu lực hoặc còn điều kiện chặn. |
| AC15 | P05 · M07–M09 | Hai phiên mở cùng hồ sơ rồi quyết định gần đồng thời. Đọc nhật ký và kiểm tra bộ đếm. | Chỉ một quyết định hợp lệ, phiên còn lại nhận thông báo tải lại. Lịch sử, số đếm và xuất dữ liệu nhất quán. |
| AC16 | P06 · M10 | Tải hai hóa đơn, một tệp phụ không khớp, một ZIP. Thử thêm tệp vượt giới hạn và hủy xem trước. | Không ghép tệp mơ hồ vào bộ đầu. Nêu tệp lỗi, giữ tệp hợp lệ. Chưa xác nhận thì chưa tạo hồ sơ. Xử lý tệp tạm theo Q35. |
| AC17 | P06 · M10 | Kế toán và Admin thử cả hai cách nộp. Đổi nhà cung cấp khi đã chọn PO, GRN. Nhà cung cấp thử gửi tham chiếu ngoài quyền. | Hai cách dùng chung bước kiểm tra. Mỗi nhóm liên kết đúng. Xóa liên kết không còn hợp lệ, báo lý do, API từ chối sai phạm vi. |
| AC18 | P06 · M10–M11 | Theo Q34, nộp một phần, mở lại nháp, thử một bộ lỗi, mất phản hồi sau gửi và ngắt dòng sự kiện. | Chỉ tạo bộ đã chọn và được tiếp nhận. Không nộp lặp, không báo xong do ngắt mạng. Kiểm tra các trường hợp dưới đây. |
| AC19 | P06 · M11–M13 | Nhà cung cấp nhận yêu cầu rồi trả lời có tệp bằng chứng. Nội bộ xem và đóng. | Việc chờ đúng bên. Giữ phiên bản, dữ liệu nguồn và kết quả. Lịch sử có tệp, người, giờ. Tệp lỗi cho thử lại. |
| AC20 | P06 · M05, M07, M10, M12–M13 | Theo Q36, thay XML từ v1, kiểm tra v2, thử gửi hai lần. Dùng tài khoản nhà cung cấp khác để đọc chi tiết và tệp. | Chỉ một phiên kế tiếp cho cùng thao tác. V1 tra cứu được, v2 đối chiếu lại. Không đọc được chủ đề, tệp hay trạng thái ngoài quyền. |
| AC21 | P07 · M01–M03 | Vào từ trang chủ, đi qua khu giới thiệu, đăng ký hai bước, thử sai mã số thuế hoặc mật khẩu xác nhận, sau đó đăng nhập lại. | Lỗi đúng trường. Một tổ chức sau thành công. Checklist dựa trên dữ liệu thật. Để sau và quay lại giữ tiến độ. |
| AC22 | P07 · M01–M03 | Mở demo trực tiếp và từ chân trang thích hợp, thử các kịch bản rồi vào tổ chức thật. | Demo cô lập, tổ chức thật không lẫn tài liệu hoặc tiến độ mẫu. Liên kết và hình ảnh hoạt động ở hai chủ đề. |
| AC23 | P08 · M14 | Mở tìm nhanh bằng phím và nút, tìm hồ sơ, điều hướng, đổi tài khoản. Gõ tiếng Việt trong biểu mẫu, tắt phím đơn. | Chỉ kết quả theo quyền. Không lộ mục gần đây của phiên trước. Không điều hướng ngoài ý muốn hoặc duyệt bằng một phím. |
| AC24 | P08 · M04/M14 | Đặt tên và lưu bộ lọc, đổi thứ tự cột và mật độ, quay lại, chuyển tổ chức, phục hồi mặc định. | Đúng cấu hình của người, bảng và tổ chức. Không mất lối mở hồ sơ. Có cách phục hồi khi cấu hình lỗi thời. |
| AC25 | P04–P06 · dữ liệu | Dùng bản sao cô lập có hồ sơ cũ, khớp nhưng chưa có người trình, thiếu tọa độ, v1/v2 và quyết định cuối. Mô phỏng đọc tương thích, khôi phục và so kết quả. | Giữ liên kết, bản gốc, quyết định, sự kiện và tính toàn vẹn nhật ký. Hồ sơ chưa có lần trình hợp lệ không được đếm là Chờ duyệt; Admin vẫn được duyệt trực tiếp khi đủ điều kiện. Không tự tạo người trình, người xác nhận hay sửa số liệu lịch sử. |
| AC26 | P09 · toàn hành trình | Từ nộp tới rà soát, giải trình, trả nội bộ, trình lại, quyết định và tra cứu. Chạy ca thích hợp trên ma trận thiết bị. | Dữ liệu và người xử lý tiếp theo nhất quán ở mọi màn hình. Không cuộn ngang toàn trang do thành phần tràn. Xem đủ hành động ở chiều cao laptop. |

## Lịch sử kiểm chứng P02 trước điều chỉnh quyền

Kết quả dưới đây thuộc P02. P02.1 thay thế quy tắc tự duyệt, xem [bằng chứng mới](10-p02.1-admin-workspace.md).

| Tiêu chí | Bằng chứng | Giới hạn |
|---|---|---|
| AC04 | [Playwright điều hướng](../../tests/e2e/navigation.spec.ts) kiểm tra đăng nhập ba vai trò, đường dẫn cũ, quay lại và tiến tới, mở tạm thanh bên, lưu lựa chọn riêng từng tổ chức, đổi tài khoản sau khi hết phiên, menu cảm ứng và tiêu điểm. [Kiểm thử đường dẫn](../../apps/web/src/app/routePaths.test.ts) bao gồm liên kết rút gọn của cả ba vai trò. | Trình duyệt dùng dữ liệu mô phỏng. Hai cấu hình điện thoại mô phỏng không chạy bài chuyên biệt cho thanh bên desktop. |
| AC05 | Cùng Admin đổi không gian và giữ quyền truy cập liên kết kế toán. Nhà cung cấp không tải trang thành viên. [Kiểm thử HTTP](../../apps/api/test/reconciliation.test.ts) xác nhận Admin được tự duyệt/duyệt trực tiếp khi đủ điều kiện, kế toán quyết định trả 403 và từ chối quyết định lặp. | Đã chạy cả kiểm thử bộ nhớ, [tranh chấp PostgreSQL](../../apps/api/test/reconciliation-postgres.test.ts) và [stack thật](../../tests/e2e/reconciliation-live.spec.ts) trong P04; xem checkpoint 17. |

**Ảnh đánh giá cục bộ** lưu tại `.openai/p02/`. Có 42 cặp `before` và `after` cho ba vai trò × hai giao diện × bảy chiều rộng 360, 390, 768, 1024, 1280, 1366 và 1920 px. Năm ảnh riêng minh họa Quản trị, menu và chặn tự duyệt. Ảnh sử dụng dữ liệu mẫu. Axe trên Chromium không phát hiện vi phạm trong nhóm quy tắc đã chạy ở trang đầu của ba vai trò, cả sáng và tối. Chưa đánh giá toàn bộ ứng dụng với trình đọc màn hình.

## AC10 · Ngưỡng doanh nghiệp và nhắc nhở cá nhân

Giả định ngưỡng doanh nghiệp là 85%, kế toán A đặt 95%, kế toán B đặt 85%. Mỗi dòng thử riêng một trường thông thường chưa xác nhận, không có điều kiện chặn khác.

| Độ tin cậy | Kế toán A | Kế toán B | API cho trình |
|---|---|---|---|
| 84,99% | Bắt buộc | Bắt buộc | Chưa |
| 85% | Gợi ý | Bình thường | Có |
| 92% | Gợi ý | Bình thường | Có |
| 95% | Bình thường | Bình thường | Có |

Thử đặt mức cá nhân thấp hơn sàn từ giao diện và API. Không cho hạ điều kiện bắt buộc. Khi Admin tăng sàn lên 93% trước lúc gửi, trường 92% chưa xác nhận trở thành bắt buộc cho cả hai. Thử thêm trường 99% có cảnh báo ngân hàng. Yêu cầu xem riêng và giữ cảnh báo cho đến khi xác minh theo F05.

## AC18 · Nộp phần hợp lệ và tiếp tục bản nháp

Dùng lô thử nhỏ gồm hai bộ hợp lệ A, B, một bộ C còn thiếu và một tệp rời. Lặp cho nhà cung cấp và hai cách nộp nội bộ.

| Thao tác | Kết quả cần thấy |
|---|---|
| Giữ tệp rời trong nháp, chỉ chọn A rồi xác nhận | Đúng một hồ sơ A. Mở lại còn B, C và tệp rời. B hợp lệ vẫn chưa nộp. |
| Hoàn thiện C rồi rời màn hình, mở lại | B và C chỉ được gửi khi người dùng xác nhận. Tệp rời không bị ghép tự động. |
| Gửi B và C, B đã lưu nhưng mất phản hồi, C bị từ chối | Đọc lại kết quả B, chỉ sửa và thử lại C. Không tạo B lần hai kể cả khi mở hai cửa sổ. |
| Mở nháp bằng tài khoản khác ngoài phạm vi | Không xem được tệp, tên nhóm hay nội dung nháp. |
| Bản xem trước hết hiệu lực khi nháp còn hạn | Kiểm tra lại trước khi nộp. Không mất tệp nháp hoặc ảnh hưởng bộ đã tiếp nhận. |

### AC18 · Kiểm tra các mốc thời gian của Q35

Dùng đồng hồ mô phỏng trong môi trường thử để kiểm tra thời hạn 7 ngày kể từ lần chỉnh sửa hợp lệ cuối. Giả sử lần lưu đầu và kết quả xem trước đầu tiên đều lúc 09:00 ngày 01/04, cùng múi giờ. Mỗi nhánh dưới đây bắt đầu từ bản nháp đó.

| Thao tác | Kết quả mong đợi |
|---|---|
| Thử xác nhận ở hai bản độc lập lúc 09:29 và 09:30 ngày 01/04 | Bản đầu còn hiệu lực nếu nội dung chưa đổi. Bản sau đã hết 30 phút, cần kiểm tra lại. Tệp còn nguyên và hạn nháp của bản sau vẫn là 09:00 ngày 08/04. |
| Chỉ mở xem lúc 08:59 và 09:00 ngày 06/04 | Cảnh báo xuất hiện từ 09:00, đúng 48 giờ trước hạn. Mở xem không gia hạn. |
| Lưu thay đổi thành công lúc 10:00 ngày 06/04 | Hạn mới là 10:00 ngày 13/04. Cảnh báo cũ biến mất. Kiểm tra lại nhóm đã đổi trước khi nộp. |
| Lưu lặp cùng nội dung hoặc lưu lỗi | Giữ hạn cũ, không báo thành công khi lỗi. |
| Không chỉnh sửa tới 09:00 ngày 08/04 | Nháp hết hạn, không thể nộp kể cả khi còn trang đang mở. Kiểm tra dọn tệp tạm và chạy lại tác vụ dọn. |
| Hủy rồi xác nhận xóa nháp của lô đã nộp một phần | Hủy giữ nguyên nháp. Sau xác nhận chỉ phần nháp bị loại. Giữ tệp còn tham chiếu, hồ sơ đã nộp và bằng chứng đã gửi. |

### AC20 · Kế thừa có chọn lọc và so sánh phiên bản theo Q36

Dùng bộ mẫu trong [M05 và M07](05-screen-specifications.md) có 10 đơn vị, đơn giá trên PO là 120.000 ₫. Lưu lại kết quả, tệp và lịch sử v1 trước mỗi lần thử độc lập.

| Tình huống | Kết quả cần quan sát |
|---|---|
| Sửa XML, giữ PDF cũ có giá sai | Nếu PDF bắt buộc, chặn nộp đến khi có bản tương ứng. Nếu tùy chọn, cho bỏ bản sai. Không dùng PDF cũ làm nguồn của v2. |
| Thay XML và PDF, xác nhận PO, GRN và biên bản giao nhận hợp lệ | Xem trước và chi tiết v2 cùng ghi 2 thay, 3 giữ. Biên bản đính kèm riêng trong trao đổi chỉ xuất hiện ở chủ đề. Dọn nháp vẫn mở được nguồn của cả hai phiên. |
| Liên kết GRN mất hiệu lực sau bước xem trước | Máy chủ bác lựa chọn cũ, chỉ ra mục cần kiểm tra. Nhà cung cấp không được tự chọn GRN nội bộ. |
| Đổi thứ tự dòng, có hai dòng trùng nhãn | Không ghép nhầm theo vị trí hoặc nhãn. Với dòng xác định được, thấy đơn giá 132.000 → 120.000 ₫, thành tiền giảm 120.000 ₫ và mở đúng nguồn hai bên. |
| Làm chậm rồi thử lại tác vụ đánh giá | Chạy lại OCR cho tệp đã đổi cần OCR, đối chiếu cả bộ và kiểm tra rủi ro v2. Khi chưa có kết quả, không báo khớp. Giữ nguyên lịch sử v1. V2 không có xác nhận hay quyết định kế thừa và phải được kế toán trình hoặc Admin trình, duyệt trực tiếp khi đủ điều kiện. |
| Mất phản hồi, gửi lại cùng mã, rồi thử hai cửa sổ với hai mã khác nhau | Cùng mã trả cùng kết quả. Với hai mã cạnh tranh trên cùng cha, chỉ một phiên mới được tạo, cửa sổ còn lại nhận thông báo xung đột. |
| Thử giữ tệp của nhà cung cấp khác hoặc đọc so sánh ngoài tổ chức | Từ chối ở máy chủ, không làm lộ tên tệp, số liệu, liên kết tải hay ghi chú nội bộ. |

## Đối chiếu bộ mẫu S1–S6

Tham chiếu [hướng dẫn demo](../04-demo-guide.md). Dùng thêm dữ liệu kiểm thử xác định cho các trường hợp mẫu chưa bao phủ. Không phụ thuộc vào việc OCR trực tiếp luôn trả đúng một tỷ lệ cố định.

| Mẫu | Mục đích | Ca liên quan |
|---|---|---|
| S1 khớp | “Sẵn sàng trình” → Kế toán trình → “Chờ duyệt” → Admin quyết định theo Q30 | AC12, AC26 |
| S2 lệch giá và lượng | Đúng căn cứ, trả về và trình ngoại lệ | AC06, AC11, AC13 |
| S3 XML và PDF khác nhau | Giữ hai nguồn, không tự xóa cảnh báo | AC08, AC14 |
| S4 scan khó đọc | Kiểm vị trí thật và trường phải xem | AC07–AC10 |
| S5 tài khoản và mã số thuế | Nhiều tín hiệu rủi ro, phân quyền xác minh | AC14, AC15 |
| S6 ZIP và mô tả song ngữ | Tệp, dòng hàng, kết quả khớp và hai mốc trước/sau khi kế toán trình nếu khớp hoàn toàn | AC12, AC16–AC18 |

## Kiểm thử theo lớp khi được phép triển khai

- **Web và hợp đồng.** Dùng Vitest trong [web](../../apps/web/src), kiểm tra mã hóa biểu mẫu, điều hướng, dữ liệu trống, lỗi, focus và phân quyền hiển thị. Kiểm tra script tương ứng trong [package web](../../apps/web/package.json).
- **Máy chủ.** Mở rộng [reconciliation.test.ts](../../apps/api/test/reconciliation.test.ts), [reconciliation-postgres.test.ts](../../apps/api/test/reconciliation-postgres.test.ts) và [reconciliation-challenger.test.ts](../../apps/api/test/reconciliation-challenger.test.ts) cho các ca quyền, tranh chấp, tỷ lệ, trạng thái và chống ghi lặp. Chỉ dùng cơ sở dữ liệu thử cô lập. Kiểm tra ca cần kết nối thực sự được chạy.
- **Dịch vụ Python.** Mở rộng [test_document_extractor.py](../../services/agent-service/tests/test_document_extractor.py) và [test_reconciliation_engine.py](../../services/agent-service/tests/test_reconciliation_engine.py) về trường lặp, vùng tổng hợp, ngưỡng và trạng thái khi còn việc.
- **Trình duyệt.** [Bộ public](../../tests/e2e/landing.spec.ts) và [bộ có phiên](../../tests/e2e/reconciliation-live.spec.ts) đã có Axe. Bộ có phiên cần `PYNEATH_E2E_LIVE=1` và hệ thống thử riêng. Ca đầy đủ đang giới hạn ở Chromium desktop. Không tính các trình duyệt khác là đã được phủ chỉ vì có trong cấu hình.

## Ma trận thiết bị và bằng chứng

| Nhóm | Kích thước CSS dự kiến | Luồng ưu tiên |
|---|---|---|
| Điện thoại | 360×800, 390×844, 430×932 | Chụp/chọn tệp, phản hồi, timeline, xem căn cứ, xác nhận duyệt |
| Tablet | 768×1024, 1024×768 | Xoay màn hình khi đang xem trường, giữ phiên và điều hướng |
| Laptop | 1280×720, 1280×800, 1366×768, 1440×900 | Chia cột, thanh hành động, bàn phím, dữ liệu dài |
| Desktop | 1920×1080, 2560×1440 | Khoảng đọc, mật độ và bảng nhiều cột |

[Playwright hiện tại](../../playwright.config.ts) mặc định sáng và giảm chuyển động. Đề xuất chạy luồng cốt lõi ở 390×844 và 1366×768 với hai chủ đề và hai mức chuyển động, giữ các kích thước kiểm thử đang có. Các kích thước còn lại kiểm tra bố cục theo luồng ưu tiên. Thử thêm Chromium, Firefox và WebKit trên những tính năng phụ thuộc trình duyệt. Thiết bị mô phỏng chưa xác nhận camera vật lý.

Mục tiêu WCAG 2.2 AA cần cả Axe và kiểm tra thủ công. Dùng bàn phím, trình đọc màn hình, phóng to 200%, thử vùng đọc hẹp, tắt chuyển động và kiểm tra trạng thái khi không thấy màu. Cho phép cuộn ngang cục bộ nếu bảng cần so sánh hai chiều và vẫn có cách tới từng cột.

Lưu ảnh so sánh có kiểm soát dữ liệu, nhật ký thử và chênh lệch được giải thích trong lần triển khai. Khi có lỗi quyền, mất dữ liệu, ghi lặp, quyết định sai, sai bằng chứng hoặc luồng chính chưa thể kiểm tra, báo rõ ca bị ảnh hưởng trước khi kết luận nghiệm thu.
## P02.2 · Tiêu chí toolbar và số đếm

| Tiêu chí | Bằng chứng |
|---|---|
| Một hàng, dropdown sau tab cuối, tìm kiếm phải, co theo vùng thực tế | tests/e2e/toolbar.spec.ts quét 1440 xuống 320 px, giữ nguyên kết quả và từ khóa |
| Lựa chọn đơn, badge theo tìm kiếm, KPI tổng, nguyên nhân giao nhau | toolbar.spec.ts kiểm tra số kết quả, số badge, KPI và đổi bộ lọc |
| Không ghi 0 khi đang tải, số dài không tràn | toolbar.spec.ts dữ liệu tải chậm và 9, 10, 99, 100, 1000 hồ sơ |
| Quyền và trách nhiệm theo vai trò | work-classification.test.ts và reconciliation.test.ts kiểm tra các bên phản hồi, dữ liệu khác supplier và tổ chức |
| Không có truy vấn chi tiết từng hàng | Service listBundles gọi listWorkEvidence một lần. Repository dùng ba truy vấn theo lô |
| Dropdown cuộn tới cuối, bàn phím, focus khi resize | toolbar.spec.ts và design-system.spec.ts |
| Sáng, tối và chiều rộng đại diện | Capture 54 ảnh theo ba vai trò, hai theme và chín kích thước, thêm ba ảnh tình huống Admin |

[Xem kết quả và giới hạn](12-p02.2-adaptive-toolbar.md), [checkpoint](11-p02.2-checkpoint.md).


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.


## Ca nghiệm thu bổ sung P05

| Mã | Thao tác | Kết quả cần đạt |
|---|---|---|
| AC27 | Hai lệnh thu hồi cùng phiên và gửi lại operationId | Một v2, giữ quyết định v1, bỏ xác nhận/lần trình/kết luận cũ, bắt buộc đánh giá lại, chỉ cộng giá trị quyết định hiện hành |
| AC28 | Nhà cung cấp gọi danh sách, chi tiết, timeline | Chỉ thấy nội dung chủ động chia sẻ, không đọc lý do nội bộ hoặc kết luận/timeline nội bộ |
| AC29 | Nhiều cảnh báo, thay chứng từ/hiệu chỉnh hoặc revision chính sách | Mỗi cảnh báo cần kết luận hợp lệ, thay dữ liệu làm kết luận cũ hết hiệu lực, xác minh và quyết định là hai sự kiện |

## P07 · Kiểm chứng AC21–AC22

- AC21: HTTP/PostgreSQL thật kiểm tra transaction đăng ký cạnh tranh, tiến độ đọc từ dữ liệu active và receipt, xác nhận chính sách theo revision, quyền Admin/tenant và để sau theo từng người. Browser kiểm tra hai bước/lỗi đúng trường/quay lại không mất giá trị, phục hồi phản hồi đăng ký bị mất mà không tạo lại, và 1→5 bước với receipt thật.
- AC22: metadata phiên xác định tổ chức đánh giá; demo không tự thay phiên, không đóng góp tiến độ thật và không được xác nhận checklist thật. Giữ S1–S6 và tải tệp. Các ca P04–P06 tiếp tục chạy trong suite live.
- Luồng identity mới đặt sau chuỗi nghiệp vụ trong cùng suite serial và chờ cửa sổ xác thực trước khi bắt đầu; không đổi giới hạn20 yêu cầu/phút, CSRF hoặc strict console/error checks.
- [Checkpoint](23-p07-checkpoint.md) ghi kết quả cuối và giới hạn; [ảnh](evidence/verune-onboarding/compare.html) tách public trước/sau và tổ chức local thử.
