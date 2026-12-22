# P04 · Smart Review và điều kiện trình duyệt

## Phạm vi đã duyệt và trạng thái

Triển khai toàn bộ P04 trên `feat/smart-review`, tiếp nối P03 tại `develop` 0d61d8d. Người dùng cho phép frontend/backend/contracts/Agent, migration cộng thêm, checkpoint, kiểm thử, Master Plan, ảnh so sánh và draft PR vào develop. Không merge hoặc deploy. [Checkpoint](17-p04-checkpoint.md) ghi điểm tiếp tục và kết quả cuối.

## Hành vi

Smart Review nhận danh sách từ API, chọn tài liệu và lọc Bắt buộc, Gợi ý thêm, Tất cả, Đã xác nhận. Xem nguồn mở đúng tài liệu trong Hybrid Workspace P03; không tự vẽ tọa độ khi thiếu provenance. Trường trọng yếu hoặc có cảnh báo cần thao tác riêng. Chỉ các trường ít rủi ro, không cảnh báo, cùng tài liệu được xác nhận nhóm; cả nhóm được kiểm tra trước khi ghi.

Xác nhận đúng giữ nguyên giá trị và confidence. Sửa và hoàn nguyên là thao tác riêng, có người/thời điểm, operationId và sự kiện. Bản sửa đang nhập còn nguyên khi lỗi; có thể tải phiên mới để đối chiếu hoặc bỏ bản sửa. Không tự xác nhận tài liệu thứ hai, dòng khác hoặc phiên bản mới. Source-reading là tác vụ riêng khi OCR chưa ánh xạ được; trường có giá trị thiếu không được xác nhận như một giá trị đã biết.

Admin đặt sàn OCR mặc định 85%, trong khoảng 50–99%. Mức cá nhân chỉ bổ sung gợi ý, không được thấp hơn sàn. Các giá trị cũ thấp hơn được clamp khi đọc; PATCH thấp hơn sàn bị từ chối. So ngưỡng trên số chưa làm tròn. Confidence gốc không tăng lên 100% sau sửa.

Tỷ lệ hiệu chỉnh = số giá trị hiện khác baseline / số trường có baseline so sánh được, cùng bộ/phiên/tài liệu/dòng. Lưu lặp không tăng số trường. Hoàn nguyên giảm tỷ lệ. Không có baseline thì `correctionRate: null`, hiện “Chưa đủ dữ liệu” và loại khỏi trung bình; trường compatibility `fieldCorrectionRate` vẫn còn cho client cũ. Nguồn gốc là XML/ocrPayload bất biến; không suy baseline từ giá trị từng bị sửa hoặc dòng hàng hiện tại.

Điều kiện trình duyệt dùng chung projection ở detail, queue và metrics. Máy khuyến nghị khớp không có nghĩa con người đã trình. `workflowState` tách ready_to_submit/awaiting_approval/needs_action/processing/completed, giữ enum status cũ để đọc tương thích. Chờ duyệt chỉ đếm hồ sơ có người trình hợp lệ và còn đủ điều kiện. Header nhà cung cấp và bộ lọc giải trình nội bộ cũng theo quy tắc này; lọc OCR dùng số trường còn phải rà.

Trình thường khi khớp hoặc mọi sai lệch trong dung sai. Giữ mặc định giá 2%, lượng 0%, tiền 50.000 ₫; fixture biên 3% không đổi mặc định. Ngoại lệ chỉ mở khi mọi mã vượt ngưỡng thuộc chính sách, có lý do và tài liệu/trao đổi đã giải quyết thuộc chính hồ sơ, được Admin xác minh qua thao tác riêng. Mặc định danh sách mã ngoại lệ rỗng; Admin chủ động chọn chính sách. Lượng vượt thực nhận cần giải trình đã xử lý. Cả hai đường đều chặn thiếu PO/GRN cấu trúc, nguồn lỗi, OCR chưa xong, giải trình đang mở, rủi ro và kết quả dùng chính sách cũ.

Kế toán được trình, không được quyết định. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Với sai lệch ngoại lệ, duyệt thường bị chặn, duyệt ngoại lệ có lý do và căn cứ hợp lệ. Xác minh căn cứ, trình và quyết định là các sự kiện riêng. Từ chối vẫn cần lý do. Chỉnh dữ liệu hoặc cập nhật giải trình trên hồ sơ còn mở hủy lần trình/căn cứ cũ; không sửa quyết định và audit lịch sử.

## Contracts, API và lưu trữ

- `packages/contracts/src/smart-review.ts`: catalog trường, giá trị chuẩn hóa, projection rà soát và eligibility; schema runtime cho DTO/lệnh.
- `POST /reconciliation/bundles/:id/ocr-review`: documentId, expectedUpdatedAt, expectedPolicyRevision, operationId, group và items(confirm/edit/revert). `recheck: true` với items rỗng chạy lại đánh giá theo chính sách hiện tại, không tạo xác nhận giả.
- `POST /reconciliation/bundles/:id/exception-evidence`: Admin, lý do, documentIds/messageIds, phiên hồ sơ và revision chính sách. Chỉ nhận căn cứ đã tồn tại trong hồ sơ; không upload tệp mới trong P04.
- Propose/decision đọc lại eligibility trong giao dịch khóa hàng. UI gửi phiên hồ sơ/chính sách; client cũ vẫn chịu kiểm tra eligibility hiện hành. Cập nhật OCR cũ thiếu documentId/expectedUpdatedAt bị từ chối, không còn global `_reviewed` bypass.
- Agent nhận requiredReviewKeys/confirmedReviewKeys theo từng tài liệu. Kết quả lỗi/không đầy đủ khi review trả lỗi, không đổi thành local success. Kết quả trả muộn không ghi đè phiên/policy mới.
- Migration `0002_smart_review.sql` bổ sung `review_ledger`, `ocr_required_threshold`, `exception_codes` và constraint ngưỡng. Không xóa hoặc viết lại chứng từ/quyết định/audit cũ, không OCR lại hàng loạt, không backfill xác nhận. Baseline có thật được đọc từ payload gốc; lịch sử thiếu baseline tiếp tục là unknown.
- Invoice line IDs được giữ khi đánh giá lại, bảo toàn liên kết giải trình. Queue đọc evidence theo lô, không gọi getBundleDetail trong vòng lặp. Rà soát PDF PO/GRN không sửa danh mục PO/GRN đã chọn; dữ liệu cấu trúc của các tham chiếu này vẫn là nguồn đối chiếu.

## Kiểm chứng

| Nhóm | Kết quả cục bộ |
|---|---|
| Lint/build và boundaries | Qua; không thêm dependency |
| Tooling | 38 ca |
| API/PostgreSQL | 66 ca, không skip; migration thật trên PG17 riêng |
| Web | 78 unit + 2 boundary |
| Agent/Tesseract | 30 ca, vie/eng, deterministic |
| Chromium và Axe | 35/35 ca kết hợp với stack thật và 2 ca nhãn/bộ lọc bổ sung; CI chạy kết hợp 37 ca trên draft PR |
| Security gate | Qua; unknown rỗng, giữ nguyên ngoại lệ dependency đã có |

Bao phủ 20 trường với 0%→5%→5%→10%→5%; trường trùng tên ở hai tệp; nhóm chứa critical bị từ chối; gửi lại operationId; hai review tranh chấp trên PG chỉ một commit; chính sách cũ và Agent lỗi; dữ liệu gốc/confidence/line IDs bất biến; quyền kế toán/Admin; ngưỡng 84,999%/85%; giá 102.999/103.000/103.001 ở fixture 3% và tiền 50.000/50.001. Luồng thật S1–S6 có OCR xác nhận từng trường, trình và quyết định, tự duyệt/direct approval, giải trình, metrics. Ca ngoại lệ thật tách Admin xác minh → kế toán trình → Admin duyệt ngoại lệ, mỗi sự kiện đúng một lần.

## Ảnh và đánh giá

[Trang so sánh tương tác](evidence/smart-review/compare.html) có 8 cặp ảnh Kế toán/Admin × 1366/390 × sáng/tối. Ảnh trước giữ nguyên từ C0. Cùng giá trị nghiệp vụ P03; bản sau bổ sung metadata nguồn để minh họa phép tính baseline, không diễn giải counter legacy 5% như lịch sử xác nhận thật. Đây là fixture, không chứa dữ liệu người dùng thật. PDF giữ nguyên màu bản gốc.

P05 tiếp tục luồng xác minh rủi ro và trả nội bộ đầy đủ. P06 tiếp tục upload tệp căn cứ mới, bản nháp và phiên bản. P04 cung cấp phần căn cứ tồn tại tối thiểu để trình ngoại lệ không rơi vào đường cụt. Chưa phát hành hoặc chạy migration trên staging/production. Khi được duyệt phát hành, áp dụng migration cộng thêm trước API mới; không xóa cột khi quay lui. Nếu cần dừng thao tác ghi, giữ đọc bản gốc và lịch sử; không khôi phục global reviewed hoặc bỏ kiểm tra eligibility.

Snapshot Drizzle 0002 được sinh từ schema và kiểm tra không drift; delta đúng ba cột cùng một constraint. Luồng live giữ nguyên bảo vệ auth; hai ca native chạy tuần tự và chờ cửa sổ auth dùng chung IP trước ca ngoại lệ.
