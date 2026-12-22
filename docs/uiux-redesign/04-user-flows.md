# 04 · Luồng nghiệp vụ từ tiếp nhận đến quyết định

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Đặc tả màn hình](05-screen-specifications.md) · [Nhật ký quyết định](09-decision-log.md)

Các bước dưới đây mô tả hành vi đích. Tên bước diễn tả việc người dùng thấy. Các đề xuất về mã trạng thái và cách lưu dữ liệu được ghi riêng trong [kiến trúc kỹ thuật](06-technical-architecture.md).

## F01 · Bắt đầu với tổ chức mới

1. Khách chọn **Đăng ký doanh nghiệp**. Bước một nhập tên và mã số thuế. Bước hai nhập họ tên người quản trị, email công việc, mật khẩu và xác nhận. Quay lại giữ các giá trị phù hợp trong biểu mẫu, không lưu mật khẩu vào bộ nhớ trình duyệt của ứng dụng.
2. Sau khi đăng ký thành công, vào không gian thật. Hiển thị mục đã tạo tổ chức và các việc tiếp theo gồm thêm kế toán viên, thêm nhà cung cấp, xem chính sách và tiếp nhận bộ đầu tiên.
3. Chọn một mục mở đúng tác vụ. Hoàn tất xong quay lại tiến độ. Cho phép để sau. Dùng dữ liệu thực, không đánh dấu chính sách đã được xem chỉ vì hệ thống có giá trị mặc định.
4. Khi quay lại, tiếp tục phần còn lại hoặc hiển thị công việc vận hành nếu đã xong. Tổ chức đánh giá đi qua trang demo riêng.

## F02 · Hai cách nộp, chung một lần kiểm tra

```text
Nhà cung cấp ── Nộp tự động ─────────────────┐
Kế toán/Admin ─ Chọn tự động ────────────────┼─ Xem từng nhóm ─ Xác nhận ─ Theo dõi từng bộ
Kế toán/Admin ─ Chọn NCC, PO, GRN rồi tải ──┘
                          Tệp mơ hồ ── Gán vào nhóm hoặc xác nhận giữ trong nháp
```

**Tự động.** Kéo thả, chọn tệp hoặc chụp ảnh khi thiết bị hỗ trợ. Phân loại XML, PDF, ảnh và tệp trong ZIP. Cho xem lý do gợi ý nhóm. Nếu tên tệp khớp nhiều nhóm hoặc không khớp nhóm nào, giữ tệp ở mục “Cần phân loại”. Cho phép di chuyển bằng menu bên cạnh thao tác kéo thả. Khi không có nhóm hợp lệ, giữ danh sách để sửa.

**Thủ công nội bộ.** Chọn nhà cung cấp, PO và GRN theo quyền trước khi thêm tệp. Giới hạn lựa chọn phụ thuộc. Đổi nhà cung cấp làm mất hiệu lực liên kết cũ không phù hợp và báo rõ trường nào cần chọn lại. Nếu gợi ý tự động xung đột với lựa chọn thủ công, yêu cầu xác nhận thay vì thay âm thầm.

**Q34 · Nộp một phần lô.** Xem số tệp, loại, bên liên quan, lỗi và phần còn thiếu từng nhóm. “Sẵn sàng nộp” nghĩa là đủ điều kiện tiếp nhận. Kết quả đối chiếu và điều kiện trình duyệt được đánh giá ở các bước sau.

1. Người dùng chọn một hoặc nhiều bộ hợp lệ. Có thể chọn tất cả bộ hợp lệ hoặc giữ cả lô trong nháp. Với từng tệp chưa rõ nhóm, yêu cầu gán hoặc xác nhận giữ riêng trong nháp.
2. Trước khi gửi, hiển thị số bộ đã chọn, số bộ còn lại và số tệp chưa gán. Chỉ nộp sau khi người dùng xác nhận. Bộ thiếu thông tin không cản bộ hợp lệ khác.
3. Giữ lại các bộ chưa hoàn thiện, bộ hợp lệ chưa chọn và tệp chưa gán. Khi người dùng mở lại nháp, kiểm tra lại điều kiện nộp và cho sửa phần còn thiếu. Không tự gửi khi các bộ đó trở nên hợp lệ.

**Ví dụ.** Trong 20 bộ, 16 bộ đủ điều kiện. Nếu người dùng nộp thành công 16 bộ thì còn 4 bộ nháp. Nếu họ chỉ chọn 15 bộ và tất cả đều thành công, còn 5 bộ nháp, gồm cả 1 bộ đã sẵn sàng.

**Kết quả.** Mỗi nhóm có mã hồ sơ hoặc lỗi riêng. Khi một nhóm thất bại sau khi nhóm khác đã lưu, thử lại đúng nhóm lỗi. Nếu mất kết nối sau khi gửi, tra cứu kết quả lần gửi trước khi thử lại. Mất dòng cập nhật không có nghĩa xử lý đã hoàn tất.

### Q35 · Lưu và tiếp tục bản nháp nộp chứng từ

| Sự kiện | Điều người dùng thấy |
|---|---|
| Tạo hoặc chỉnh sửa nội dung hợp lệ | Tự động lưu. Khi lưu thành công, hiển thị hạn mới sau 7 ngày kể từ lần chỉnh sửa đó. |
| Chỉ mở xem, tải lại trang hoặc kiểm tra lại một lô không đổi | Giữ hạn cũ. |
| Kết quả xem trước đã đủ 30 phút | Kiểm tra lại trước khi nộp, giữ nháp còn hạn và các tệp đã lưu. Cho người dùng kiểm tra lại nhóm trước khi xác nhận. |
| Còn 48 giờ hoặc ít hơn trước khi hết hạn | Hiện cảnh báo trong ứng dụng cùng giờ hết hạn. Nếu có chỉnh sửa được lưu, tính lại cảnh báo theo hạn mới. |
| Chủ động xóa | Yêu cầu xác nhận, nêu rõ số bộ và tệp chưa nộp bị ảnh hưởng. Hủy thao tác giữ nguyên nháp. |
| Nháp hết hạn hoặc người dùng xác nhận xóa | Ngừng cho nộp từ nháp này. Chỉ dọn tệp tạm không còn tham chiếu. Hồ sơ đã tiếp nhận và bằng chứng đã gửi vẫn tra cứu được theo quyền. |

## F03 · Rà soát và hiệu chỉnh

1. Kế toán mở hàng đợi, lọc hồ sơ và chọn vấn đề ưu tiên. Hiện đồng thời tệp gốc cùng phiên bản và giá trị đối chiếu nếu đủ chiều rộng.
2. Chọn sai lệch để mở đúng nguồn. Chỉ đánh dấu khi xác định được trường, tài liệu, trang và vùng thật. Với XML, chỉ tới dữ liệu có tên. Với tệp thiếu tọa độ, đưa liên kết mở bản gốc. Không lấy vị trí gần giống làm căn cứ.
3. Tách việc bắt buộc khỏi gợi ý cá nhân theo Q33. Với trường cần rà soát, áp dụng quy tắc xác nhận riêng hoặc theo nhóm ở bảng dưới. Hiển thị số lượng và phạm vi trước khi ghi.
4. Nếu giá trị đã đúng, ghi nhận người xác nhận và thời điểm. Nếu sửa, giữ giá trị trước, sau, nguồn và phiên bản. Nếu hủy hoặc máy chủ trả lỗi, giữ nháp và nêu việc cần làm tiếp.
5. Đối chiếu lại dữ liệu liên quan. Nhãn “Đã xác nhận” thuộc trường OCR. Cảnh báo quyền thụ hưởng hoặc vượt dung sai chỉ thay đổi theo kết quả kiểm tra nghiệp vụ.
6. Cập nhật hàng đợi và điều kiện trình bằng kết quả máy chủ. Chuyển đến vấn đề tiếp theo hoặc quay lại đúng tập hồ sơ đã lọc.

### Q33 · Xác định việc cần rà soát

Độ tin cậy thấp hơn ngưỡng doanh nghiệp tạo yêu cầu bắt buộc. Từ ngưỡng doanh nghiệp đến dưới ngưỡng cá nhân, người dùng chỉ nhận gợi ý. Ngưỡng cá nhân bằng hoặc cao hơn ngưỡng doanh nghiệp. Khi hai ngưỡng bằng nhau, không có khoảng nhắc thêm. Cảnh báo nghiệp vụ vẫn được xử lý riêng theo F04.

| Ví dụ với doanh nghiệp 85%, cá nhân 95% | Trạng thái khi không có cảnh báo khác | Ảnh hưởng đến gửi duyệt |
|---|---|---|
| 84,99% | Cần rà soát | Chặn đến khi xử lý |
| 85% hoặc 92% | Gợi ý kiểm tra | Không chặn |
| 95% hoặc 99% | Bình thường | Không chặn |

| Trường cần xem | Cách xác nhận |
|---|---|
| Tài khoản thụ hưởng, mã số thuế | Từng trường |
| Tổng tiền, thuế GTGT, đơn giá, số lượng | Từng trường, đúng dòng hàng |
| Số hóa đơn, ký hiệu, ngày lập | Có thể theo nhóm nếu không có sai lệch |
| Tên hàng hóa, đơn vị tính, ghi chú | Có thể theo nhóm nếu không có cảnh báo |
| Bất kỳ trường nào có cảnh báo nghiệp vụ | Luôn xem riêng, kể cả khi OCR có độ tin cậy cao |

**Tỷ lệ hiệu chỉnh** bằng số trường hiện khác kết quả máy ban đầu chia cho tổng số trường có cơ sở so sánh trong phiên bản, nhân 100%. Không đếm số lần lưu. Khi không có cơ sở tính, hiện “Chưa đủ dữ liệu”.

**Ví dụ nghiệm thu.** Có 20 trường so sánh được. Xác nhận đúng 3 trường và sửa 1 trường cho kết quả 5%. Sửa tiếp chính trường này sang giá trị khác bản gốc vẫn là 5%. Sửa thêm trường thứ hai đưa tỷ lệ lên 10%. Hoàn nguyên một trường về kết quả máy đưa tỷ lệ về 5% và giữ lịch sử mọi lần thay đổi.

## F04 · Điều kiện gửi duyệt

Các điều kiện có thể đồng thời tồn tại. Hiển thị tất cả, ưu tiên điều kiện đang chặn. Không suy luận mọi điều kiện từ một nhãn trạng thái.

| Tình huống | Hành động tiếp theo | Hệ quả |
|---|---|---|
| Đang xử lý hoặc chưa có kết quả hợp lệ | Chờ, thử lại hoặc bổ sung nguồn | Chưa kết luận đã khớp |
| Trường quan trọng thuộc diện bắt buộc chưa xác nhận | Đi tới trường | Chặn trình khi chưa giải quyết |
| Trường ít rủi ro cần rà soát chưa xác nhận | Chọn trường và xác nhận theo nhóm | Chặn trình đến khi hoàn tất phần bắt buộc. Chỉ ghi nhận trường đã chọn. |
| Chỉ còn gợi ý cá nhân | Có thể kiểm tra thêm | Không làm đổi điều kiện trình hoặc số việc bắt buộc của tổ chức |
| Thiếu chứng từ bắt buộc theo chính sách | Yêu cầu bổ sung | Chặn tới khi đủ |
| Khớp hoàn toàn, hết điều kiện chặn | Kế toán xem hồ sơ ở “Sẵn sàng trình” và bấm “Trình duyệt” | Chỉ vào “Chờ duyệt” khi máy chủ ghi thành công lần trình (Q30) |
| Chênh lệch trong dung sai, kể cả đúng ngưỡng | Hiện số lệch và ngưỡng. Kế toán trình thường sau khi hết chặn. | Giữ nhãn “Trong dung sai” để phân biệt với “Đã khớp” |
| Đơn giá vượt dung sai | Kế toán bổ sung căn cứ, ghi lý do và trình ngoại lệ | Admin duyệt ngoại lệ có lý do nếu chính sách cho phép |
| Số lượng vượt thực nhận ngoài dung sai | Kế toán yêu cầu giải trình và bổ sung căn cứ | Chỉ trình ngoại lệ khi chính sách cho phép. Nếu không, phải xử lý sai lệch từ nguồn. |
| Đổi tài khoản, nghi trùng, nghi sửa XML/PDF hoặc cảnh báo mã số thuế | Yêu cầu xác minh theo Q31 | Chặn cả trình thường và ngoại lệ đến khi xác minh, đánh giá lại và hết điều kiện chặn. Yêu cầu xác minh vẫn gửi được. |
| Nhiều vấn đề cùng lúc | Hiện lý do chặn và thao tác đến từng vấn đề | Lý do ngoại lệ không xóa điều kiện khác |

**Q30 · Hồ sơ khớp hoàn toàn, cập nhật P02.1.** Kết quả “Đã khớp” mô tả phép đối chiếu. Kế toán phải trình để Admin quyết định. Admin được trình hoặc phê duyệt trực tiếp khi đủ điều kiện. Khi trình, ghi người, thời điểm và phiên bản. Người trình có thể là Admin tự duyệt sau đó. Trả lại xử lý, hiệu lực lần trình và phân loại dữ liệu cũ được triển khai theo P04–P05.

**Q32 · Xét tất cả điều kiện trước khi chọn cách trình.** Với đơn giá đặt 100.000 ₫ và dung sai 3%, giá 103.000 ₫ vẫn trong ngưỡng. Giá 103.001 ₫ vượt ngưỡng. Nếu giá trong ngưỡng nhưng tổng tiền vượt ngưỡng riêng, hồ sơ không đủ điều kiện trình thường. Nếu thiếu chứng từ bắt buộc, phải bổ sung trước cả khi đã có lý do ngoại lệ.

Khi bấm gửi, máy chủ kiểm tra lại quyền, phiên bản, căn cứ và chính sách. Trường hợp dữ liệu đổi trong lúc đọc phải tải lại kết quả và yêu cầu xem xét lại. Không tự gửi tiếp sau khi làm mới.

## F05 · Phê duyệt và xử lý nội bộ

| Hành động | Điều kiện và đích đến | Nội dung được ghi |
|---|---|---|
| Phê duyệt | Admin có quyền, hồ sơ đủ điều kiện thông thường | Quyết định, người, giờ và phiên bản |
| Duyệt ngoại lệ | Có ngoại lệ được phép, đã có căn cứ và lý do, hết điều kiện chặn | Phân biệt lý do người đề xuất với lý do người duyệt |
| Trả về kế toán | Thiếu căn cứ có thể bổ sung nội bộ | Việc cần làm và lý do chỉ nội bộ. Rời danh sách chờ quyết định. |
| Yêu cầu xác minh | Có tín hiệu cần kiểm tra thêm | Loại rủi ro, người phụ trách theo chính sách và chứng cứ kết luận |
| Từ chối | Không chấp nhận phiên bản đang xét | Lý do nội bộ và phần được phép chia sẻ phải tách biệt |

**Trả về** giữ nguyên chứng từ. Kế toán bổ sung căn cứ, kiểm tra lại và trình lần mới. Lịch sử giữ cả lần trước. Nhà cung cấp chỉ có việc phải làm khi người nội bộ chủ động gửi một yêu cầu được chia sẻ.

**Q31 · Một Admin có thể xác minh và phê duyệt cùng hồ sơ.** Không yêu cầu Admin thứ hai. Admin được tự phê duyệt khi đủ điều kiện.

1. Admin xem bằng chứng, ghi căn cứ, lý do và kết luận xác minh. Lịch sử lưu người thực hiện, thời điểm và phiên bản.
2. Hệ thống đánh giá lại. Nếu kết luận chưa đủ, còn cảnh báo chặn hoặc đánh giá lại gặp lỗi, giữ hồ sơ ở bước cần xử lý và hiển thị lý do.
3. Khi đủ điều kiện và đã có lần trình cần thiết, chính Admin vừa xác minh có thể chọn phê duyệt trong một thao tác riêng. Ghi quyết định thành sự kiện thứ hai. Việc lưu kết quả xác minh không tự phê duyệt hồ sơ.

**Hai người cùng mở hồ sơ.** Sau quyết định đầu tiên hợp lệ, màn hình còn lại cần báo trạng thái mới và từ chối lệnh cũ. Phiên bản đã kết thúc chỉ cho tra cứu hoặc bắt đầu luồng khác theo quyền.

## F06 · Giải trình, bằng chứng và thay thế chứng từ

| Nhà cung cấp muốn làm gì? | Tác vụ | Phiên bản và đối chiếu |
|---|---|---|
| Giải thích vì sao giao hàng thiếu | Phản hồi văn bản | Giữ phiên bản và chuyển yêu cầu cho nội bộ xem |
| Gửi biên bản làm căn cứ | Đính kèm trong chủ đề được chia sẻ | Giữ phiên bản, giữ dữ liệu nguồn và kết quả đối chiếu |
| Thay XML, PDF hoặc tài liệu làm nguồn đối chiếu | Nộp lại từ hồ sơ gốc | Tạo phiên bản kế tiếp, liên kết cha, đối chiếu lại, không thừa hưởng phê duyệt |

Nếu phụ lục cần trở thành nguồn tính toán, giải thích hệ quả và chuyển sang nộp phiên bản. Chỉ báo đã gửi phản hồi khi máy chủ xác nhận.

### Q36 · Nộp lại với kế thừa có chọn lọc

Từ v1, chọn **Thay thế chứng từ gốc**. Màn hình nêu lý do, phiên bản gốc và danh sách nguồn theo hai nhóm **Cần thay thế** và **Được kế thừa**. Khi thêm tệp mới, kiểm tra lại các liên kết trước khi cho xác nhận.

| Thành phần của v1 | Cách xử lý khi tạo v2 |
|---|---|
| XML có đơn giá sai | Yêu cầu XML đã sửa. Kiểm tra thông tin hóa đơn và nhà cung cấp. |
| PDF thể hiện hóa đơn cũ | Nếu bắt buộc, yêu cầu PDF khớp XML mới. Nếu tùy chọn, cho bỏ bản cũ hoặc thay bằng bản tương ứng. |
| Đơn đặt hàng (PO), phiếu nhập kho (GRN) | Giữ từng liên kết còn hợp lệ. Nếu mất liên kết, báo rõ và chuyển nội bộ xử lý theo quyền. |
| Nguồn khác còn hiệu lực, ví dụ biên bản giao nhận | Cho kiểm tra và xác nhận giữ lại từng nguồn. Phân biệt với biên bản chỉ gửi trong trao đổi. |
| Bằng chứng giải trình | Giữ theo chủ đề và quyền xem. Không tự chuyển thành đầu vào tính toán. |

Sau khi người nộp xác nhận danh sách, tạo v2 gắn với v1. Nếu bị từ chối, giữ nguyên v1 và cho sửa phần lỗi. Nếu mất phản hồi, tra cứu kết quả trước khi gửi lại. Nếu đã có phiên bản mới hơn, mở bản hiện hành để kiểm tra lại lựa chọn.

Chạy lại OCR cho tài liệu thay đổi có dùng OCR. Đối chiếu toàn bộ nguồn của v2 và kiểm tra lại rủi ro. Xác nhận OCR, kết luận xác minh, lần trình và quyết định cũ chỉ còn trong lịch sử v1. Kế toán xem phần thay đổi, hoàn tất các mục bắt buộc và trình v2 kể cả khi đã khớp hoàn toàn.

Dòng thời gian ví dụ đi từ **v1 đã nhận → yêu cầu bổ sung → phản hồi kèm biên bản → yêu cầu sửa hóa đơn → v2 đang đối chiếu**. Chỉ hiển thị mốc thực sự xảy ra và được chia sẻ. Chủ đề có phản hồi vẫn cần người nội bộ xem trước khi đóng.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.
