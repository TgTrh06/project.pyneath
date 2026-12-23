# P06 · Smart Upload, nộp từng phần và giải trình

## Phạm vi bàn giao

Người dùng duyệt toàn bộ phương án A trên `feat/smart-upload`, tiếp nối P05 tại develop `709c38f`, P05 production `4284d0c` qua PR #25. Đợt này gồm frontend, API, contracts và migration `0004_smart_upload.sql`; tái sử dụng Agent hiện có. Không thêm dependency ứng dụng. Bàn giao draft PR vào develop, chưa merge hoặc deploy.

| Phần | Hành vi triển khai |
|---|---|
| A · Nháp trên máy chủ | Lưu chủ sở hữu, tổ chức, nhóm, tệp và revision trong PostgreSQL. Chỉ chủ nháp được mở và sửa. |
| B · Smart Upload dùng chung | Nhà cung cấp dùng nhận diện tự động. Kế toán và Admin chọn tự động hoặc thiết lập thủ công. PO/GRN theo nhà cung cấp, đổi lựa chọn sẽ bỏ liên kết không còn phù hợp. |
| C · Nộp từng phần | Chọn các nhóm hợp lệ, kiểm tra lại và xác nhận. Nhóm chưa chọn, nhóm cần xử lý và tệp chưa phân loại ở lại nháp. Theo dõi kết quả từng nhóm. |
| D · Action Center và lịch sử | Hiện việc cần nhà cung cấp phản hồi, hồ sơ chờ doanh nghiệp, hồ sơ hoàn tất và nháp còn hạn. Lịch sử chia sẻ lấy từ dữ liệu hồ sơ/chủ đề, không lấy ghi chú nội bộ trong audit. |
| E · Bằng chứng trao đổi | Tải tệp vào một chủ đề, xem người gửi/giờ và gửi cùng nội dung phản hồi. Tệp chưa gửi chỉ chủ tệp được đọc; sau khi gửi được đọc theo quyền hồ sơ. |
| F · Kế thừa có chọn lọc | Chuẩn bị nháp từ phiên hiện hành, tự chọn nguồn cũ giữ lại, nêu lý do và nộp lại. Đánh giá toàn bộ phiên mới từ bytes gốc, không kế thừa xác nhận OCR, kết luận, ngoại lệ, lần trình hay quyết định. |
| G · So sánh phiên bản | Nội bộ xem nguồn trước/sau, số nguồn thay/giữ/thêm/bỏ, trường hóa đơn, dòng hàng và chênh lệch số lượng/đơn giá/thành tiền. |

## Quy tắc thời gian và lưu nội dung

- Nháp hết hạn sau **7 ngày từ lần sửa nội dung hợp lệ lưu thành công cuối cùng**. Cảnh báo từ đúng **48 giờ trước hạn**. Mốc giờ tuyệt đối do API trả về.
- Chỉ mở xem, lưu lại cùng nội dung, kiểm tra lại hoặc lưu lỗi không gia hạn. Sửa thành công tăng revision và hủy bản xem trước cũ.
- Bản xem trước có hiệu lực **30 phút**; đúng mốc 30 phút phải kiểm tra lại. Kiểm tra không xóa tệp và không gia hạn nháp.
- Khi hết hạn, máy chủ chặn sửa/nộp. Các kết quả tiếp nhận vẫn tra cứu được. Xóa nháp có xác nhận, chặn khi còn nhóm đang xử lý.
- Nhãn nhóm/lý do thay thế lưu khi rời trường; lựa chọn và phân loại lưu ngay. Lỗi giữ dữ liệu đang nhập, cho thử lại hoặc đọc lại trạng thái máy chủ. Không hiển thị lưu thành công khi API lỗi.

## Nhận diện và nộp chứng từ

Giới hạn kế thừa từ hệ thống: 10 tệp mỗi lượt, 15 MiB mỗi tệp, tối đa 50 tệp và 30 MiB sau giải nén trong một lô nháp. XML, PDF, PNG, JPG/JPEG và ZIP được hỗ trợ. Giao diện nêu từng tệp không hợp lệ và giữ phần hợp lệ; API cũng tách ZIP lỗi khỏi các tệp hợp lệ cùng lượt. Tệp bị lỗi trích xuất ở lại nháp để kiểm tra/thử lại. Máy chủ tiếp tục áp dụng giới hạn multipart trước khi nhận toàn bộ nội dung.

Gợi ý nhóm theo số hóa đơn đã trích xuất hoặc tên tệp chuẩn hóa. Tệp phụ chỉ tự ghép khi có đúng một nhóm phù hợp. Tệp mơ hồ nằm trong vùng **Cần phân loại**, không ghép vào nhóm đầu. Người dùng chuyển tệp, tách/thêm nhóm và chỉ chọn phần muốn nộp. API kiểm tra số hóa đơn, số XML, mã số thuế, quyền nhà cung cấp và quan hệ PO/GRN/phiên nguồn. Chưa xác nhận Smart Upload thì chưa tạo hồ sơ đối chiếu.

Màn hình xác nhận nêu rõ phần gửi và phần giữ lại. Sau khi máy chủ ghi nhận, mỗi nhóm có trạng thái **Đang chờ xử lý → Đang đối chiếu → Đã tiếp nhận / Cần kiểm tra**. Chỉ có bundle ID khi đã tiếp nhận thành công. Nhóm lỗi có thể sửa, kiểm tra lại rồi thử lại riêng; nhóm thành công hoặc đang xử lý không được sửa hay gửi lại.

## Lưu trữ và phục hồi

Migration 0004 bổ sung bốn bảng: `upload_drafts`, `upload_objects`, `upload_jobs`, `evidence_operations`. Không viết lại hồ sơ P05. Chủ nháp dùng khóa ngoại `ON DELETE SET NULL` để thao tác xóa tài khoản không bị chặn; nháp đó không còn truy cập được và tệp hết hạn vẫn được dọn.

Tệp mới có bản ghi giữ chỗ với storage key trước khi ghi bytes. Trạng thái `writing` giữ được dấu vết khi tiến trình dừng giữa lúc ghi. Tệp tải lên được giữ riêng cho tới transaction kiểm tra revision và nhận vào nháp; lượt tải bị xung đột không làm thay đổi nội dung nháp hiện hành.

Worker PostgreSQL chạy cùng API, polling mỗi 2 giây, tối đa 5 nhóm nối tiếp mỗi vòng, dùng `FOR UPDATE SKIP LOCKED`. Mỗi claim có lease 15 phút, heartbeat 30 giây. Khi tiến trình dừng, worker khác nhận lại lease hết hạn. Không cần Redis hay dịch vụ queue mới.

Bundle ID cố định theo job. Ghi toàn bộ hồ sơ và receipt `accepted` trong **cùng transaction**; lease token cũ không thể ghi đè kết quả. Mã lần gửi gắn với chủ nháp, revision, nhóm và payload; gửi lại cùng lệnh đọc cùng receipt, đổi payload bị từ chối. Polling đọc trạng thái bền vững; mất mạng hoặc mất dòng sự kiện không được coi là hoàn thành.

Tác vụ dọn chạy mỗi phút, mỗi lô tối đa 50 tệp. Loại khỏi truy vấn tệp có nguồn hồ sơ, bằng chứng đã gửi, nháp còn hạn hoặc job đang chạy, sau đó khóa và kiểm tra lại trước khi xóa. Việc dọn không bị mắc ở 50 nguồn đang được tham chiếu. Trạng thái `deleting` cho phép thử lại khi lưu trữ lỗi; local và S3 đều hỗ trợ xóa đúng key. Không quét/xóa cả prefix hoặc bucket.

## Bằng chứng và quyền Admin

Bằng chứng gắn vào message/chủ đề, có audience rõ là doanh nghiệp và nhà cung cấp của hồ sơ. Nó không trở thành `reconciliation_documents`, không thay bytes nguồn, version, số liệu hay kết quả đối chiếu. Các phản hồi gửi lại cùng mã không tạo message trùng. Nhà cung cấp không được đóng chủ đề của doanh nghiệp.

Sau khi nội bộ giải quyết chủ đề, message có bằng chứng dùng được làm căn cứ xác minh ngoại lệ P04 và xác minh rủi ro P05. Máy chủ kiểm tra message thuộc đúng hồ sơ và chủ đề đã giải quyết. Kết luận rủi ro mới gắn fingerprint với căn cứ đã chọn; không tự phê duyệt sau khi gửi bằng chứng. Fingerprint không dùng message giữ định dạng tương thích với P05.

Admin giữ toàn quyền phía công ty, gồm tạo hồ sơ, rà soát, xác minh, trình, duyệt trực tiếp và tự duyệt khi đủ điều kiện. Xác minh và quyết định vẫn là hai thao tác riêng. Quy tắc AC14 đã duyệt không thay đổi.

## Nguồn thay thế và lịch sử

Người dùng được chuẩn bị nháp từ hồ sơ đã có quyết định cuối. Nộp nguồn mới chỉ được thực hiện sau khi Admin thu hồi quyết định theo P05 và xử lý trên phiên hiện hành. Các tham chiếu hoặc timestamp đã thay đổi sau xem trước đều cần kiểm tra lại.

Nguồn giữ lại phải thuộc đúng phiên cha, không nhận ID từ hồ sơ/tổ chức khác. Khi có hóa đơn mới, phải bỏ/thay các bản hóa đơn cũ có thể không còn tương ứng; không âm thầm dùng PDF cũ cùng XML đã đổi. Nguồn không bắt buộc có thể bỏ. Nguồn được giữ được đọc từ bytes bất biến và trích xuất lại bằng adapter hiện hành.

PO/GRN và nhà cung cấp được khóa, đọc lại và so với đầu vào đã đánh giá ngay trong transaction tiếp nhận. Nếu thay đổi trong lúc Agent chạy, transaction hủy toàn bộ và nhóm chuyển sang cần kiểm tra.

Một cha chỉ có một phiên kế tiếp. Khóa cha, kiểm tra revision và ràng buộc duy nhất bảo vệ hai cửa sổ cạnh tranh. Phiên cũ có liên kết sang phiên mới, giữ nội dung và quyết định/lần trình lịch sử. Nó ra khỏi chỉ số cần xử lý và không còn được sửa OCR, trình hay quyết định mới. Không đổi trạng thái cũ thành đã duyệt để đánh dấu lịch sử.

So sánh dòng chỉ ghép khi có duy nhất cùng dòng PO và đơn vị ở cả hai phía. Trùng nhãn, đổi thứ tự hoặc không xác định được tham chiếu sẽ hiển thị dòng riêng chưa ghép, không suy đoán theo vị trí. Cặp nguồn thay thế chỉ tự nối khi duy nhất cùng loại; trường hợp mơ hồ hiện thêm/bỏ để kiểm tra. Liên kết tải hai bên đều qua API theo quyền. Nhà cung cấp không được đọc API so sánh nội bộ.

## Kiểm chứng và bằng chứng

| Kiểm tra | Kết quả |
|---|---|
| Lint/boundary và build toàn workspace | Đạt; không thêm dependency. Cảnh báo chunk PDF/Zod từ toolchain được giữ trong log. |
| API và PostgreSQL 17 | 89/89, không skip. |
| API và PostgreSQL 18 | 89/89, không skip. |
| Web unit/boundary | 79 + 2. |
| Agent OCR/LangGraph | 30/30. |
| Root tooling | 38/38. |
| Security audit gate | Đạt theo allowlist hiện có; không có advisory mới ngoài danh sách được repo chấp nhận. |
| Nâng cấp P05 → P06 | Giữ nguyên toàn bộ dữ liệu trong 20 bảng cũ; đọc hồ sơ cũ tương thích sau migration. |
| Dump PG17 → restore PG18 | 24 bảng, cột, default, nullability, ràng buộc nghiệp vụ và số bản ghi bằng nhau. Verifier bỏ qua cách PG18 biểu diễn native NOT NULL trong danh sách constraint, vẫn so sánh nullability của mọi cột. |
| Chromium/Axe stack thật và hồi quy | 38/38; gồm mất phản hồi xác nhận, mở lại nháp và gửi bằng chứng qua UI thật. |
| Ảnh UI | 44 ảnh, zero Axe violations/page errors trên fixture; đã kiểm tra desktop và mobile. |

Các ca mới phủ AC16–AC20/AC25: thời hạn 7 ngày/48 giờ/30 phút, lưu không đổi/lưu lỗi, xung đột tải, gửi trùng hoặc đổi payload, nộp một phần, mất phản hồi, phục hồi lease, sửa nhóm lỗi, quyền tệp/chủ đề, bằng chứng riêng nguồn, kế thừa có chọn lọc, cạnh tranh phiên con, chặn phiên cuối và dọn tệp có tham chiếu. Kiểm thử ngắt phản hồi xác nhận qua trình duyệt vẫn chỉ tạo một hồ sơ; nhóm chưa chọn và tệp rời còn sau reload.

Ảnh [so sánh P05/P06](evidence/smart-upload/compare.html) dùng fixture thống nhất cho ba vai trò, sáng/tối ở 1366 và 390px; thêm upload 1920/768px, Action Center, lịch sử, bằng chứng và so sánh phiên. Luồng thật kiểm tra overflow ở 360/390/768/1366px. Ảnh fixture không thay thế kiểm chứng nghiệp vụ bằng stack thật.

## Vận hành khi phát hành sau khi được duyệt

1. Xác nhận backup và khả năng restore của môi trường đích; migration 0004 là bổ sung bảng, chưa cần backfill hồ sơ cũ.
2. Phát hành API/migration và web tương thích trong cùng đợt; Agent không đổi contract.
3. Smoke một lô nhỏ: xác nhận một phần, đọc receipt, reload phần còn lại; gửi bằng chứng và kiểm tra nguồn không đổi.
4. Nếu cần dừng ghi, giữ API đọc receipt/nguồn/bằng chứng theo quyền, ngừng lượt preview/confirm mới và dừng worker bằng quy trình ứng dụng. Không tự nộp lại nhóm đã thành công hoặc xóa bảng/tệp P06.
5. Sau sự cố, đối soát receipt trước khi thử lại. Không quay lui bằng cách xóa migration hoặc khôi phục UI cũ rồi tự gửi lại cả lô.

Đợt triển khai hiện tại không thực hiện những bước phát hành trên. Xem [checkpoint tiếp tục](21-p06-checkpoint.md) để biết commit, PR và CI hiện hành.
