# 06 · Kiến trúc kỹ thuật dự kiến

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Quy trình](04-user-flows.md) · [Lộ trình](07-implementation-roadmap.md) · [Nhật ký quyết định](09-decision-log.md)

Đối chiếu tĩnh tại `1a48839`. Tên API mới và mô hình dữ liệu dưới đây là đề xuất để đánh giá phạm vi. Chưa thêm endpoint, thư viện, bảng, cấu hình hoặc migration.

## 1. Trách nhiệm và điểm thay đổi

| Lớp | Thành phần đang có | Phần cần bổ sung |
|---|---|---|
| Web | [AppLayout](../../apps/web/src/app/AppLayout.tsx), [thành phần dùng chung](../../apps/web/src/shared/components), [client](../../apps/web/src/shared/api/clients/reconciliation.ts) | Bố cục theo công việc, giữ ngữ cảnh, bộ nhập dùng chung, phân biệt xem trước và ghi |
| Hợp đồng | [reconciliation.ts](../../packages/contracts/src/reconciliation.ts), [preferences.ts](../../packages/contracts/src/preferences.ts) | Kiểu dữ liệu theo phạm vi người nhận, vị trí bằng chứng, các thao tác hợp lệ, phản hồi từng nhóm và tùy chọn bảng |
| API | [controller](../../apps/api/src/modules/reconciliation/presentation/reconciliation.controller.ts), [service](../../apps/api/src/modules/reconciliation/application/reconciliation.service.ts), [ports](../../apps/api/src/modules/reconciliation/application/reconciliation.ports.ts) | Kiểm tra quyền, tính điều kiện quyết định, xử lý xung đột, phối hợp giao dịch và nhật ký |
| Đối chiếu | [agent-client.ts](../../apps/api/src/modules/reconciliation/infrastructure/agent-client.ts), [models.py](../../services/agent-service/app/reconciliation/models.py), [document_extractor.py](../../services/agent-service/app/reconciliation/document_extractor.py), [reconciliation_engine.py](../../services/agent-service/app/reconciliation/reconciliation_engine.py) | Nguồn tọa độ, khóa trường, đánh giá từng trường, tách kết quả khớp khỏi thao tác của người dùng |
| Dữ liệu | [schema](../../apps/api/src/modules/reconciliation/infrastructure/reconciliation.schema.ts), [repository](../../apps/api/src/modules/reconciliation/infrastructure/reconciliation.repository.ts), [lưu tệp](../../apps/api/src/modules/reconciliation/infrastructure/document-storage.ts) | Ghi nhận phiên bản, xác nhận, tác vụ nội bộ, bằng chứng, lần nộp và sự kiện có phạm vi |

Ứng dụng web điều khiển trình bày và nháp. API quyết định tính hợp lệ và quyền. Dịch vụ trích xuất cung cấp kết quả phân tích. Cơ sở dữ liệu lưu kết quả đã cam kết. Quyết định trên giao diện chỉ có hiệu lực sau phản hồi thành công từ API.

## 2. Từ danh sách đến màn hình đối chiếu

`GET /api/v1/reconciliation/bundles` hiện trả thông tin tóm tắt gồm rủi ro, trạng thái, mã, phiên bản và tỷ lệ sửa. Hợp đồng tóm tắt chưa có tổng tiền, lý do ưu tiên hay số việc cần xử lý. Không tải chi tiết từng bộ để lấp các cột trong bảng.

- Đề xuất mở rộng tóm tắt bằng giá trị tiền có thể thiếu, tiền tệ, lý do ngắn được phép hiển thị và việc cần người dùng thực hiện. Đảm bảo bộ lọc và số đếm cùng phạm vi. Không coi dữ liệu chưa trả về là 0.
- `GET /bundles/:id` cung cấp chi tiết. Đề xuất trả thêm phiên cập nhật, điều kiện còn thiếu và hành động theo người dùng. Phân biệt mã phiên bản tài liệu `version` với số lần cập nhật cùng phiên bản `revision`.
- Tách dữ liệu phản hồi nội bộ và bên ngoài. Kiểm tra cả danh sách, chi tiết, tệp, dòng sự kiện, tìm kiếm và lịch sử. Hiện `projectBundleSummary` có `decisionReason` và `projectBundleDetail` có dữ liệu phân tích. Cần lọc ở server trước khi thêm ghi chú nội bộ. Không để client tự che thông tin nhạy cảm.
- Khi thay đổi lựa chọn nhanh, hủy hoặc bỏ qua phản hồi của hồ sơ trước. Chỉ áp dụng nháp cho đúng tổ chức, người, bộ, phiên bản và tài liệu.

Từ đây các địa chỉ đối chiếu rút gọn đều có tiền tố `/api/v1/reconciliation`.

## 3. Vị trí bằng chứng và Smart Review

**Hiện trạng.** Bộ trích xuất có `_synthesize_fallback_boxes` tạo khung theo vị trí định sẵn và `_assign_field_keys_to_boxes` ghép theo chuỗi. Khung cũ không chứa thông tin đủ để phân biệt nguồn. [OcrBoundingBoxViewer](../../apps/web/src/shared/components/documents/OcrBoundingBoxViewer.tsx) hiển thị ảnh thật ở nhánh ảnh. Nhánh PDF của lớp OCR dùng khung mô phỏng. [XmlPdfPreviewer](../../apps/web/src/shared/components/documents/XmlPdfPreviewer.tsx) có chế độ tệp gốc riêng.

**Đề xuất nối dữ liệu.** Truyền từ Python qua API đến web mã tài liệu, trường, dòng nếu có, trang, hệ tọa độ, vùng và loại nguồn. Phân biệt vùng đo được, vùng tổng hợp và nguồn chưa biết. Chỉ tô khi đủ bằng chứng về trang thật, tỷ lệ, chiều xoay, phạm vi khung và quan hệ duy nhất với trường. Với vùng cũ, nhiều kết quả, thiếu trang, nét chữ lặp hoặc lỗi tải, hiện đường mở tệp. Không suy ra độ tin cậy vị trí từ độ tin cậy OCR. Chọn phương án hiển thị trang PDF thật sau thử nghiệm P03. Nếu chưa đáp ứng, giữ đường đọc tệp và ghi rõ giới hạn.

**Hiện trạng lưu.** [OcrInlineEditorCard](../../apps/web/src/shared/components/reconciliation/OcrInlineEditorCard.tsx) gửi nhiều giá trị đã điền và lấy tài liệu đầu. API thêm các khóa có giá trị vào `editedFieldKeys` và đặt `_reviewed`. Hàm `_has_unreviewed_low_confidence` có nhánh kết luận chung cho cả bộ. Ngưỡng giao diện hiện chọn được, trong khi hàm Python dùng 0,85 và `needsReview`.

**Q33 · Một ngưỡng bắt buộc cho mỗi doanh nghiệp.** Máy chủ lấy chính sách từ tổ chức của phiên. Giữ mức nhắc cá nhân trong [hợp đồng tùy chọn](../../packages/contracts/src/preferences.ts). Quy đổi phần trăm cấu hình và độ tin cậy từ 0 đến 1 về cùng đơn vị trước khi so sánh, chỉ làm tròn khi hiển thị.

- Với độ tin cậy hợp lệ, thấp hơn mức doanh nghiệp thì bắt buộc. Nếu đạt mức doanh nghiệp nhưng thấp hơn mức cá nhân thì chỉ gợi ý. Từ mức cá nhân trở lên không nhắc theo ngưỡng. Trường thiếu độ tin cậy vẫn hiển thị “Chưa có độ tin cậy”. Không tự suy ra đã đạt.
- Đề xuất trả mức bắt buộc, mức nhắc hiệu lực và lý do rà soát. Mức hiệu lực là giá trị lớn hơn giữa mức tổ chức và tùy chọn đã lưu, mặc định theo tổ chức khi chưa chọn. Kiểm tra giới hạn ở API cài đặt. Hai người có mức nhắc khác nhau vẫn nhận cùng kết quả cho phép trình một hồ sơ.
- Đồng bộ `LOW_CONFIDENCE_THRESHOLD` ở bước trích xuất với quy tắc đánh giá sau đó. Phân biệt cờ sinh từ ngưỡng cố định cũ với lý do độc lập như bằng chứng mơ hồ. Đánh giá lại trên độ tin cậy gốc nếu có. Không dùng tùy chọn cá nhân để tính trạng thái chung hoặc xóa cảnh báo rủi ro.
- Khi chính sách thay đổi giữa lúc mở và gửi, kiểm tra lại điều kiện tại máy chủ, trả về các mục mới cần xử lý. Giữ nguyên lịch sử quyết định đã kết thúc. Ghi nhận chính sách đã áp dụng để giải thích quyết định cũ.

**Đề xuất hợp đồng.** Kế thừa `PATCH /bundles/:id/ocr-fields` cho sửa. Bổ sung thao tác xác nhận riêng hoặc hợp đồng phiên bản mới cho đợt rà soát. Đầu vào gồm định danh thao tác, phiên cập nhật đã đọc và từng mục `documentId + fieldKey + lineNo nếu có + hành động`. Chỉ mục sửa có giá trị thay thế. Chuẩn hóa các khóa như `vendorTaxCode` và `sellerTaxCode` tại biên, bảo toàn số 0 đầu. Tránh gộp hai dòng hoặc hai tài liệu có cùng nhãn.

| Bước xử lý | Kết quả yêu cầu |
|---|---|
| Kiểm tra | Kiểm tra quyền, nguồn, phiên, trường được phép và quy tắc xác nhận nhóm. Từ chối cả nhóm khi một mục không còn hợp lệ, chỉ rõ mục cần tải lại. |
| So sánh | So giá trị sau chuẩn hóa kiểu dữ liệu. Giá trị giống nhau không tăng số trường sửa. Giữ kết quả máy và xác nhận người dùng riêng. |
| Đánh giá lại | Xử lý theo từng trường và từng tài liệu. Token không gắn được trường cần đường rà soát tài liệu riêng, không làm mất các trường còn chờ. |
| Ghi | So phiên lần nữa khi ghi. Lưu kết quả cập nhật, số đếm, thay đổi và sự kiện trong một giao dịch. Nếu đánh giá lỗi, không báo hoàn tất. |
| Trả về | Trả trạng thái mới, việc còn thiếu, tỷ lệ và phiên mới. Từ chối quyết định dùng kết quả đối chiếu đã cũ. |

**Q33 · Cách tính tỷ lệ.** Giữ kết quả trích xuất ban đầu cho từng trường có thể so sánh trong cùng phiên bản. Dùng khóa tài liệu, trường và dòng để đếm duy nhất. Mẫu số gồm toàn bộ trường so sánh được, kể cả trường chưa cần rà soát. Tử số chỉ gồm trường hiện khác kết quả ban đầu sau chuẩn hóa. Hoàn nguyên loại trường khỏi tử số, giữ nguyên sự kiện sửa và hoàn nguyên. Không dùng tập khóa đã từng gửi làm tử số.

Hợp đồng hiện quy định `fieldCorrectionRate` là số từ 0 đến 1. Khi có cơ sở, trả phần tỷ lệ theo thang này và định dạng phần trăm ở web. Nếu mẫu số bằng 0 hoặc thiếu dữ liệu gốc để tính đáng tin cậy, đề xuất bổ sung dấu hiệu thiếu dữ liệu để báo cáo và giao diện hiện “Chưa đủ dữ liệu”. Không ép mẫu số về 1, không đưa giá trị thiếu vào trung bình như 0% và không tính lại lịch sử khi thiếu bằng chứng.

## 4. Đề xuất, quyết định và xác minh

**Hiện trạng khi lập kế hoạch.** Với bộ khớp hoặc trong dung sai, `classify_bundle_outcome` có thể trả `proposed_approval`. Khi tạo bộ, service lưu trạng thái đó với `submittedBy` mà chưa có `proposedBy`. `proposeApproval` chặn một số trạng thái nhưng chưa kiểm tra toàn bộ điều kiện Q30–Q33. `decideBundle` kiểm tra trùng người khi đã có người trình. Đây là lý do cần phân biệt khuyến nghị máy, lần trình và quyết định.

**Quy tắc Q30 và Q32.** Tài khoản `accountant` hoặc `admin` thuộc đúng tổ chức được trình hồ sơ qua `POST /bundles/:id/propose-approval`. Máy chủ lấy người trình từ phiên, ghi thời điểm, phiên bản, loại đề xuất và sự kiện trong cùng giao dịch. Đề xuất dùng mã `ready_to_submit` cho “Sẵn sàng trình” và chỉ dùng `proposed_approval` sau khi trình thành công. Admin được duyệt trực tiếp khi đủ điều kiện. Có lần trình hợp lệ thì ghi đúng người trình. Không đưa hồ sơ chưa trình vào số đếm “Chờ duyệt”.

**Thứ tự đánh giá tại cả bước trình và bước duyệt** theo [ma trận F04](04-user-flows.md).

1. Nếu đánh giá chưa hoàn tất, còn trường bắt buộc chưa rà soát, thiếu chứng từ bắt buộc hoặc rủi ro chưa được giải quyết, trả về các lý do chặn. Vẫn cho thực hiện hành động bổ sung và xác minh theo quyền.
2. Nếu có chênh lệch vượt dung sai, từng ngoại lệ phải được chính sách cho phép và có lý do cùng căn cứ liên quan. Kiểm tra quyền đọc và quan hệ với hồ sơ của căn cứ được dẫn. Thiếu điều kiện thì chặn. Khi hợp lệ, chỉ cho trình ngoại lệ và không chấp nhận lệnh duyệt thường.
3. Nếu khớp hoàn toàn hoặc mọi chênh lệch đều trong dung sai, mở trình thường. Giữ riêng kết quả `matched` và `tolerance_pass`. Kế toán cần trình, Admin có thể trình hoặc duyệt trực tiếp.

[Bộ máy đối chiếu](../../services/agent-service/app/reconciliation/reconciliation_engine.py) so giá với tỷ lệ dung sai và tổng tiền với ngưỡng VND riêng. So sánh trên giá trị gốc, kể cả tại biên, rồi mới định dạng. Ví dụ +3,001% có thể hiển thị thành +3,00% nếu làm tròn. Khi đó cần tăng độ chính xác hoặc hiện phần tiền vượt ngưỡng. Đề xuất trả loại đề xuất, căn cứ và các điều kiện chặn trong hợp đồng thay vì để web suy từ màu hay tỷ lệ đã làm tròn.

| Trục dữ liệu | Ý nghĩa đích | Điều cần tránh |
|---|---|---|
| Kết quả máy | Mức rủi ro, chênh lệch, trường cần xem | Suy từ khớp sang con người đã đồng ý |
| Lần trình | Người trình nếu có, thời điểm, phiên, loại thông thường hoặc ngoại lệ, lý do | Gán người tải lên làm người trình khi thiếu dữ liệu |
| Tác vụ còn mở | Trả kế toán, xác minh, cần bổ sung bằng chứng | Ghi yêu cầu nội bộ vào chủ đề nhà cung cấp |
| Quyết định | Người quyết định, lý do, kết quả, phiên đã xét | Cho quyết định lần hai trên trạng thái cũ |

- Giữ `POST /bundles/:id/propose-approval` và `POST /bundles/:id/decision` làm điểm kiểm tra sau cùng. API dùng cùng hàm đánh giá điều kiện với dữ liệu cung cấp cho màn hình. Kiểm tra lại cả thao tác từ client cũ. Giữ yêu cầu lý do tối thiểu 5 ký tự hiện có cho `reject` và `override`.
- Đề xuất thêm tác vụ trả nội bộ và yêu cầu xác minh có trạng thái riêng thay vì ghi đè quyết định cuối. Khi trình lại, tạo lần trình mới và giữ lịch sử cũ. Cập nhật bộ đếm, bộ lọc và cách chiếu trạng thái theo từng vai trò nếu mở rộng enum.
- Kiểm tra điều kiện khi ghi bằng phiên và trạng thái kỳ vọng hoặc khóa phù hợp trong giao dịch. Cùng một thao tác gửi lại trả kết quả cũ, thao tác cạnh tranh báo xung đột. Nếu mới mở màn hình mà dữ liệu thay đổi, yêu cầu xem lại trước quyết định. Ghi nhật ký cùng lần cập nhật thành công.
- **Q31.** Cho phép cùng Admin ghi kết luận xác minh và ra quyết định, cho phép tự duyệt hoặc duyệt trực tiếp theo quyền Admin đã duyệt ở P02.1, luôn kiểm tra eligibility hiện hành. Đổi không gian Admin không đổi danh tính. Không bắt buộc hai tài khoản Admin.
- Khi lưu xác minh, ghi người, thời điểm, căn cứ, lý do, kết luận và phiên bản vào lịch sử. Khi nhận lệnh duyệt riêng, kiểm tra lại hiệu lực kết luận với dữ liệu hiện hành và các điều kiện còn chặn. Nếu hồ sơ đổi tài khoản thụ hưởng sau xác minh, không dùng kết luận cũ để duyệt tài khoản mới. Ghi sự kiện quyết định riêng khi thành công.

## 5. Smart Upload và thiết lập thủ công

**Hiện trạng.** `POST /bundles` nhận multipart với danh sách tệp, `autoBundle`, tham chiếu nhà cung cấp, PO, GRN và bộ cha ở cấp yêu cầu. [Giới hạn đầu vào](../../apps/api/src/modules/reconciliation/domain/reconciliation.ts) là 10 tệp, mỗi tệp tối đa 15 MiB. Tuân theo [quy tắc ZIP](../../apps/api/src/modules/reconciliation/domain/zip-rules.ts) và bộ giải nén riêng. `groupFilesForAutoBundle` gom theo tên đã chuẩn hóa, có nhánh ghép tệp phụ không khớp vào nhóm đầu. Dịch vụ lưu tệp, trích xuất và đánh giá từng nhóm trước khi trả kết quả. Giao dịch DB riêng từng nhóm.

**Đề xuất hợp đồng dùng chung cho cả hai cách nộp.**

| Bước | Dữ liệu vào | Dữ liệu ra và ràng buộc |
|---|---|---|
| Xem trước | Tệp, chế độ, tham chiếu được phép và bộ cha khi nộp lại | Mã bản xem trước, hiệu lực, mã tệp ổn định, loại, nhóm gợi ý, lý do và lỗi. Chưa tạo bộ chính thức. |
| Lưu và mở lại nháp | Mã nháp, phiên cập nhật, nhóm, liên kết và mã tệp đã lưu | Trả phần chưa nộp theo quyền, gồm cả tệp chưa gán. Tạo lại bản xem trước khi cần. |
| Xác nhận | Mã bản xem trước, phiên, danh sách nhóm đã chọn với mã tệp và liên kết riêng từng nhóm, mã lần gửi | Mỗi nhóm có kết quả thành công, chưa rõ hoặc thất bại. Nhóm thành công liên kết tới bộ đã tạo. Truy vấn lại được khi mất phản hồi. |

**Q34 · Bảo toàn phần chưa nộp.** [Cơ chế nháp hiện có](../../apps/web/src/shared/auth/privateDrafts.ts) dùng bộ nhớ và có thể lưu JSON trong phiên trình duyệt. Đề xuất lưu nháp tải lên phía máy chủ, giữ tham chiếu đến tệp theo tổ chức, người tạo và phạm vi nhà cung cấp. Phân biệt thời hạn của dữ liệu nháp với hiệu lực của kết quả kiểm tra. Khi bản xem trước hết hiệu lực nhưng nháp còn hạn, kiểm tra lại tệp và gợi ý nhóm trước khi cho gửi.

- Kiểm tra lại từng nhóm đã chọn tại thời điểm nộp. Không tạo bộ từ nhóm chưa chọn hay từ tệp chưa gán. Dùng mã nhóm ổn định và phiên cập nhật để phát hiện hai cửa sổ cùng nộp một nhóm.
- Ghi liên kết từ nhóm nháp đến bộ chính thức trong cùng giao dịch tạo bộ. Loại nhóm đã nhận khỏi danh sách có thể gửi. Giữ nhóm lỗi để sửa và tra cứu nhóm chưa rõ kết quả trước khi cho gửi lại. Đối soát theo mã nhóm, kể cả khi số bộ thay đổi sau thao tác tách hoặc gộp.
- Nếu nhiều nhóm cùng đến từ một ZIP, chỉ dọn dữ liệu tạm khi không còn nháp hợp lệ hay hồ sơ chính thức tham chiếu. Hết hạn bản xem trước không xóa dữ liệu nháp còn hạn.

- Với nhà cung cấp, xác định nhà cung cấp từ phiên. Các API danh mục nội bộ hiện kiểm tra quyền Admin hoặc kế toán. Nếu cần tra cứu PO bên ngoài, đề xuất endpoint giới hạn theo nhà cung cấp, chỉ trả thông tin cần chọn. Không mở danh mục nội bộ.
- Với nội bộ, kiểm tra tổ chức, nhà cung cấp, PO, GRN và quan hệ giữa chúng cho từng nhóm tại thời điểm xác nhận. Không tự gán khi thiếu căn cứ. Nộp lại giữ đúng chuỗi cha và không tự tách thành nhiều phiên bản.
- Đề xuất dùng vùng tạm có hạn, gắn với người và tổ chức. Rà soát tệp, ZIP và định dạng trước khi tạo bản xem trước. Kiểm tra lại quyền sở hữu, tệp còn hiệu lực và đủ tham chiếu trước khi ghi.
- [Transport](../../apps/web/src/shared/api/transport.ts) có thể gửi `Idempotency-Key`. Cần xác minh và bổ sung khả năng lưu kết quả phía server theo tổ chức, tác nhân, lần gửi và nhóm. Không xem việc truyền header là bảo đảm chống nộp trùng. Khóa trùng với nội dung khác phải báo xung đột.
- Lưu tệp và giao dịch DB không cùng cơ chế hoàn tác. Theo dõi liên kết tệp tạm và tệp đã cam kết. Khi thất bại chỉ dọn đối tượng tạm đã xác định đúng chủ và chưa được tham chiếu. Không xóa chứng từ đã nhận để thử lại nhóm khác.
- `GET /bundles/:id/stream` có thể phát lại `pipelineTrace` rồi kết thúc. Tách kết quả đã có với sự kiện mới. Theo dõi từng bộ, chống lặp, dừng đăng ký khi rời trang và đọc lại trạng thái khi mất kết nối. Không cần giả định có tiến trình thời gian thực trước khi có mã theo dõi.

### Q35 · Thời hạn của nháp và kết quả xem trước

Đề xuất dùng thời gian máy chủ để tính hạn và trả mốc tuyệt đối cho web. Hai mốc có mục đích độc lập.

| Đối tượng | Mốc tính hạn | Khi hết hiệu lực |
|---|---|---|
| Nháp và tệp chưa nộp | Lần đầu lưu nội dung hoặc lần lưu chỉnh sửa hợp lệ gần nhất + 7 ngày. Bắt đầu cảnh báo khi còn 48 giờ. | Chặn sửa và nộp từ nháp hết hạn ngay cả khi chưa dọn tệp vật lý. |
| Kết quả xem trước | Lúc tạo kết quả + 30 phút, ràng buộc với phiên nội dung đã kiểm tra | Kiểm tra lại nếu quá hạn hoặc nội dung liên quan đã đổi. Tạo kết quả mới không gia hạn nháp. |

- Phân biệt lần sửa nội dung với lần đọc, lưu lặp cùng nội dung, lần đánh giá tự động và lần lưu thất bại. Chỉ ghi mốc mới với thay đổi hợp lệ được lưu. Hai cửa sổ không được dùng bản cũ để khôi phục nháp đã hết hạn hoặc ghi đè nội dung mới.
- [Giao diện lưu trữ hiện có](../../apps/api/src/modules/reconciliation/application/reconciliation.ports.ts) hỗ trợ ghi và đọc. P06 cần cơ chế dọn tệp nháp phù hợp cả S3 và lưu trữ cục bộ. Trước khi dọn, kiểm tra lại hạn, phiên, quyền sở hữu và tham chiếu từ nháp còn hạn, lần gửi đang xử lý, hồ sơ đã tiếp nhận và bằng chứng giải trình.
- Nếu có giao dịch nộp chưa rõ kết quả, đối soát trước khi dọn. Chỉ dọn đối tượng tạm đã xác định không còn sử dụng. Thử lại tác vụ dọn bị lỗi không làm mất tệp đã chuyển sang hồ sơ chính thức. Chủ động xóa nháp cũng áp dụng cùng điều kiện sau khi xác nhận.

## 6. Trao đổi, phiên bản và tùy chọn

- `POST /clarifications/:threadId/messages` hiện nhận văn bản và tùy chọn giải quyết. Đề xuất liên kết tệp bằng chứng với tin nhắn, lưu loại, chủ sở hữu, phạm vi, mã tệp và thời điểm. Kiểm tra quyền khi tải xuống. Tệp bằng chứng không đi vào nguồn đối chiếu. Trả nội bộ và xác minh dùng bản ghi nội bộ tách biệt.
- Luồng nộp lại hiện có `parentBundleId`, `version` và khả năng lấy liên kết PO, GRN từ phiên cha. Kế thừa có chọn lọc cho từng tài liệu cần hợp đồng bổ sung theo Q36.
- [Tùy chọn](../../apps/api/src/modules/preferences/application/preferences.service.ts) và `/me/preferences` hiện hỗ trợ các trường trong hợp đồng gồm giao diện, bảng màu, ngôn ngữ, ngưỡng OCR. Đề xuất lưu cấu hình bảng và bộ lọc đã đặt tên theo tài khoản, tổ chức, màn hình. Khôi phục bộ lọc tức thời và vị trí trong phiên. Không đưa từ khóa nhạy cảm, tài liệu, thông tin ngân hàng vào lưu trữ dùng chung.
- Hướng dẫn ban đầu dùng số liệu tổ chức theo quyền và trạng thái “để sau” riêng. Nếu thiếu bằng chứng đã xem chính sách, bổ sung sự kiện rõ nghĩa. Tìm nhanh chỉ tìm trong tập được phép, loại bỏ kết quả cũ khi đổi phiên.

### Q36 · Đề xuất hợp đồng tạo và so sánh phiên bản

1. **Xem trước.** Trả về phiên cha, mã cập nhật, từng nguồn đủ quyền xem, trạng thái giữ hoặc thay, lý do và điều kiện còn thiếu. Khi xác nhận, gửi mã thao tác, phiên cha, tham chiếu nguồn giữ lại và cặp nguồn cũ với tệp mới. Tách riêng tệp bằng chứng của chủ đề.
2. **Xác thực và ghi nhận.** Máy chủ kiểm tra lại tổ chức, nhà cung cấp, quyền, phiên hiện hành, loại tài liệu bắt buộc, sự tương ứng XML/PDF và quan hệ PO/GRN. Ghi phiên con, danh sách nguồn và sự kiện trong cùng giao dịch. Lặp cùng thao tác trả kết quả đã có. Hai thao tác khác nhau trên cùng phiên cha chỉ tạo tối đa một phiên con trực tiếp. Trả xung đột cho thao tác đến sau.
3. **Bảo toàn nguồn.** Tham chiếu bản gốc bất biến cho tệp kế thừa, ghi rõ phiên xuất xứ và người xác nhận. Khi dọn nháp theo Q35, giữ mọi tệp còn được tham chiếu. Phục hồi tác vụ lỗi trên đúng phiên đã tạo.
4. **Đánh giá v2.** Chạy lại trích xuất cho tài liệu đã đổi. Chỉ tái sử dụng dữ liệu máy đọc của nguồn không đổi khi kiểm tra được tính tương thích. Tính lại các yêu cầu rà soát, đối chiếu cả bộ và kiểm tra rủi ro. Không sao chép xác nhận, kết luận xác minh, lần trình hoặc quyết định sang v2. Áp dụng lại Q30–Q33.
5. **So sánh.** Trả chênh lệch theo tài liệu, trường và dòng có định danh tương ứng ổn định. Không ghép chỉ theo thứ tự dòng. Khi chưa xác định được cặp, tách dòng mới và dòng cũ. Trả trạng thái xử lý theo phiên và lọc quyền cho cả hai đầu so sánh trước khi trả dữ liệu.

## 7. Thay đổi dữ liệu, tương thích và khôi phục

Giữ [migration nền](../../apps/api/drizzle/README.md) nguyên vẹn. Khi phạm vi triển khai được duyệt, ưu tiên thay đổi bổ sung theo từng tính năng. Trước khi chốt tên bảng, đối chiếu schema và dữ liệu cũ.

| Pha | Dữ liệu dự kiến | Cách xử lý bản ghi cũ |
|---|---|---|
| P03–P04 | Nguồn vùng OCR, kết quả gốc, mã phiên cập nhật, xác nhận và sửa theo trường, chính sách OCR tổ chức | Nguồn không rõ thì không tô, giữ lịch sử cũ, không tự sinh xác nhận. Đề xuất khởi tạo ngưỡng doanh nghiệp 85% để tiếp nối mức hiện tại, áp dụng mức sàn cho tùy chọn cũ. |
| P04–P05 | Lần trình, kết luận, yêu cầu nội bộ, lý do chia sẻ | Giữ quyết định cuối. Với hồ sơ còn mở thiếu người trình, đề xuất đối chiếu nhật ký và chuyển về “Sẵn sàng trình” nếu đủ điều kiện mà chưa có lần trình hợp lệ. Không tự gán người. |
| P06 | Bản xem trước, nháp và tệp chưa gán, trạng thái từng nhóm, liên kết tệp bằng chứng, dòng thời gian | Phiên bản cũ giữ mã, chuỗi cha và quyền tải. Tin nhắn cũ có danh sách tệp rỗng. |
| P07–P08 | Tiến độ, tùy chọn, bộ lọc | Mặc định an toàn khi chưa có cấu hình, bảo toàn giá trị đã lưu |

Trình tự đề xuất là thêm trường tương thích, kiểm tra đọc hai dạng, triển khai logic ghi sau khi các bên cùng hiểu hợp đồng, rồi mới bật giao diện. Dùng bản sao cô lập để so số bộ, phiên bản, quan hệ tệp, trạng thái cuối và chuỗi sự kiện trước/sau. Nếu lỗi, dừng ghi mới, giữ dữ liệu đã ghi và dùng bản tương thích đọc được cả hai dạng. Không quay về logic duyệt bỏ qua điều kiện mới. Không sửa lịch sử để làm khớp số liệu. Chưa có ủy quyền áp dụng migration hoặc chuyển hệ thống thật.
## API phân loại công việc P02.2

Endpoint danh sách bổ sung workGroup và workReasons theo vai trò. Repository lấy chứng từ, đối chiếu và trạng thái giải trình theo lô cho ID thuộc đúng tổ chức và nhà cung cấp, chỉ lấy cột cần dùng. Service gom theo ID bằng Map. Không gọi getBundleDetail từng dòng. Nhà cung cấp chỉ nhận reply_required, system_processing hoặc awaiting_response khi chưa kết thúc. Câu hỏi mới từ doanh nghiệp đổi chủ đề về open, phản hồi supplier đổi vendor_replied, resolve đổi resolved. [Chi tiết phân loại](12-p02.2-adaptive-toolbar.md) và kiểm thử HTTP xác minh chu kỳ này.


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.
