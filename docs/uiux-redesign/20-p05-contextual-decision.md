# P05 · Contextual Decision

## Phạm vi và điểm xuất phát

Người dùng duyệt toàn bộ A trên `feat/contextual-decision`, tiếp nối P04 develop `4caf56c` và production `c8e0c58`. Cho phép frontend/backend/contracts/Agent, migration, checkpoint, kiểm thử, Master Plan, ảnh và draft PR vào develop. Merge và deploy cần phê duyệt riêng.

## Hành vi

- Admin và kế toán có vùng Xác minh và xử lý nội bộ trong Hybrid Workspace. Admin trả hồ sơ với lý do, kế toán hoặc Admin hoàn tất bổ sung rồi trình lại. Mỗi lần ghi hủy hiệu lực lần trình cũ và căn cứ ngoại lệ, giữ lịch sử.
- Xác minh từng cảnh báo gốc bằng tài liệu đã trích xuất thuộc chính hồ sơ. Admin ghi kết luận đã làm rõ, cần bổ sung hoặc xác nhận có vấn đề. Kế toán chỉ yêu cầu xác minh. Cảnh báo gốc không bị xóa.
- Kết luận gắn với hồ sơ, phiên bản, dữ liệu nguồn/hiệu chỉnh, PO/GRN, toàn bộ cảnh báo và revision chính sách. Thay đổi căn cứ khiến kết luận không còn hợp lệ. Lưu kết luận bắt buộc chạy lại đối chiếu riêng trước trình hoặc duyệt.
- Admin vẫn được trình, tự duyệt và duyệt trực tiếp khi đủ điều kiện. Quyết định thường cần normalAllowed. Ngoại lệ cần exceptionAllowed, chính sách, căn cứ và lý do. Kế toán không quyết định. Xác minh không tự phê duyệt.
- Quyết định có lý do nội bộ và ô nội dung chia sẻ riêng. API danh sách/chi tiết nhà cung cấp chỉ trả phần chủ động chia sẻ, không trả contextual ledger hoặc fraud findings và bản tóm tắt nội bộ. Nhãn phía nhà cung cấp dùng Đang xác minh thông tin và Đang chờ doanh nghiệp, không suy trạng thái Chưa trình từ danh tính người trình đã được ẩn.
- Thu hồi là thao tác Admin riêng có xác nhận. Giữ nguyên quyết định v1, tạo bản ghi thu hồi và v2 trong cùng giao dịch. V2 dùng lại tệp nguồn bất biến bằng metadata mới, bỏ editedFields, xác nhận, lần trình, xác minh và quyết định. Bắt buộc đánh giá lại trước khi dùng kết quả. Mở đúng URL v2 sau thành công. Bản cũ liên kết đến v2.
- Bộ lọc có Trả về kế toán. Bộ đếm rủi ro dùng cảnh báo chưa xác minh hiện hành. Tổng tiền duyệt loại phiên đã thu hồi. Nhật ký theo hồ sơ và tìm kiếm kiểm toán giữ quyền nội bộ. Thành viên có tìm tên/email, các trang quản trị dùng từ ngữ và component chung.

## API và lưu trữ

- POST `/reconciliation/bundles/:id/contextual-actions` nhận action return/resolve_return/request_risk/conclude_risk, operationId, expectedUpdatedAt, expectedPolicyRevision, reason, findingKey, conclusion, documentIds. Schema nghiêm ngặt và xác minh quyền tại máy chủ.
- POST `/reconciliation/bundles/:id/revoke-decision` nhận operationId, expectedUpdatedAt, reason. Phản hồi là hồ sơ phiên bản điều chỉnh.
- GET `/reconciliation/bundles/:id/timeline` trả audit của hồ sơ, chỉ cho tài khoản nội bộ đúng tổ chức.
- Mở rộng decision với publicReason tùy chọn, tách khỏi reason nội bộ. Giữ endpoint P04.
- Điều chỉnh kỹ thuật so với sơ đồ bốn bảng dự kiến trong kế hoạch. Tái sử dụng review_ledger JSONB của P04 cho công việc/kết luận hiện hành và operationId, dùng audit append-only cho lịch sử từng lần trình/quyết định. Tránh tạo hai nguồn lịch sử. Không thêm dependency, không cần đổi Agent để nhận các kết luận do người xác minh. Agent vẫn trả cảnh báo nguyên gốc.
- Migration `0003_contextual_decision.sql` bổ sung CHECK ledger là object và unique index parent_bundle_id khi khác NULL, bảo đảm một phiên kế tiếp trên mỗi phiên nguồn. Snapshot 0002 giữ nguyên, snapshot 0003 kế tiếp đúng lineage.
- Giao dịch khóa hàng, ghi tác vụ/căn cứ/thu hồi cùng audit. Gửi lại operationId cùng tác nhân và nội dung trả kết quả hiện tại, nội dung khác báo xung đột. Unique index bảo vệ tranh chấp tạo phiên kế tiếp.

## Dữ liệu cũ và phục hồi

Không backfill người trình hoặc kết luận, không viết lại nguồn, quyết định hay audit. Ràng buộc một successor sẽ từ chối migration nếu dữ liệu cũ đã có nhiều nhánh con của một phiên nguồn. Cần kiểm tra trùng trước khi phát hành migration lên môi trường có dữ liệu, giữ nguyên dữ liệu để quyết định xử lý. Đợt này chỉ migration trên PostgreSQL 17 cô lập.

Nếu cần giới hạn ghi khi xảy ra lỗi, giữ đọc nguồn/lịch sử. Không xóa ledger hay đảo quyết định lịch sử. Bản phục hồi local sử dụng pg_dump/pg_restore, kiểm tra schema, constraint và số dòng. Việc này không xác nhận backup production.

## Kiểm chứng và bằng chứng

Xem [checkpoint](19-p05-checkpoint.md) cho kết quả hiện hành và điểm tiếp tục. [So sánh giao diện](evidence/contextual-decision/compare.html) dùng fixture giả lập cùng nghiệp vụ trên P04 và P05, hai vai trò, desktop/mobile, sáng/tối. PDF được chờ render thật trước khi chụp desktop. Ảnh mô phỏng không thay thế kiểm thử PG/live-stack.

P06 tiếp tục upload căn cứ mới và thay thế tệp, nháp 7 ngày. P08 tiếp tục phân công cá nhân. P05 dùng hàng đợi chung và tài liệu căn cứ đã có.
