# P05 · Checkpoint

Nhánh `feat/contextual-decision`, baseline develop `4caf56c`, P04 production `c8e0c58`. Người dùng duyệt toàn bộ A, sửa frontend/backend/contracts/Agent nếu cần, migration, checkpoint, kiểm thử, Master Plan, ảnh và draft PR vào develop. Chưa được merge hoặc deploy P05.

## Trạng thái

| Mốc | Kết quả |
|---|---|
| C0 | Baseline P04 và AC14 đã đối chiếu, worktree chụp UI P04 tại `.openai/p05/baseline` |
| C1 | Contracts, ledger và migration 0003, snapshot không drift |
| C2 | Xác minh theo cảnh báo/căn cứ/revision, phân quyền và đánh giá lại riêng |
| C3 | Trả nội bộ, trình lại, quyết định đúng hình thức, thu hồi nguyên tử tạo v2 |
| C4 | Vùng xử lý nội bộ, hộp xác minh, thu hồi và timeline |
| C5 | Bộ lọc Trả về kế toán, nội dung chia sẻ riêng, API vendor không lộ contextual/fraud findings |
| C6 | Tìm thành viên, tìm audit, từ ngữ quản trị, chỉ số rủi ro và số tiền hiện hành |
| C7 | API/PG17 73/73, Web 79 + 2, Agent 30, tooling 38, build/lint/security qua, dump/restore local qua |
| C8 | 8 cặp before/after + 4 hộp xác minh, đã xem trực tiếp desktop và mobile dark. Chromium/Axe live stack 37/37 đã qua trên mã cuối, gồm thu hồi qua UI và xác minh S5 hết rủi ro sau recheck |
| C9 | Commit triển khai `0af8069`, đã push nhánh, [draft PR #24 vào develop](https://github.com/TgTrh06/project.pyneath/pull/24). Kết quả CI hiện hành tại [checks của PR](https://github.com/TgTrh06/project.pyneath/pull/24/checks) |

## Tiếp tục

1. Local validation hoàn tất. `.openai/p05/full-browser.log` đạt 37/37, API/PG17 73/73 không skip. Đã có ảnh và đặc tả.
2. Theo dõi checks của PR #24 đến khi hoàn tất. Lưu kết quả cuối, SHA và run URL trong `.openai/p05/handoff.json` và mô tả PR để không tạo commit tài liệu lặp lại sau mỗi CI.
3. Dọn runtime/container/worktree chỉ thuộc task. Bàn giao draft để người dùng đánh giá, chưa merge hoặc deploy.
4. Nếu có lỗi CI, sửa đúng nguyên nhân và chạy lại phần bị ảnh hưởng. Giữ bảo vệ auth và dependency gate.

## Quyết định kỹ thuật

Tái sử dụng review_ledger JSONB có khóa giao dịch và audit append-only thay sơ đồ bốn bảng dự kiến, tránh trùng lịch sử. Endpoint contextual-actions dùng schema hành động có revision và operationId. Thu hồi endpoint riêng. Không thêm dependency, giữ Agent gốc, xác minh của con người ở API. Xem đặc tả 20.

## Vấn đề đã phát hiện và sửa

- Duyệt ngoại lệ trên hồ sơ đủ điều kiện thường được chặn, sửa kỳ vọng test cũ tương ứng.
- Thu hồi lấy thêm kết nối ngoài giao dịch có thể làm nghẽn pool nhỏ. Bỏ truy vấn thừa, dùng khóa hàng và unique successor trong giao dịch. PG race test đã qua.
- Null và object editedFields rỗng có cùng nghĩa, chuẩn hóa trong fingerprint. Sắp xếp tài liệu theo ID trước so sánh để thứ tự SELECT sau UPDATE không làm mất hiệu lực căn cứ không đổi. Hai ca regression riêng đã qua.
- Journal entry mới dùng idx 3 khớp tên 0003 và snapshot 0003, tránh lần sinh kế tiếp ghi đè snapshot hiện có. Giữ nguyên idx/timestamp của hai migration đã phát hành.
- Nhãn vendor dùng trạng thái công khai, không suy Chưa trình từ proposedBy đã ẩn. Web lint và 79 unit + 2 boundary qua sau điều chỉnh. E2E vendor S3/S5 được cập nhật và kiểm chứng bởi CI của HEAD tương ứng.
- Sau khi API ẩn fraud findings, giao diện vendor không được diễn giải mảng rỗng thành kết quả sạch. Chỉ hiện thông báo thành công với overallStatus khớp hợp lệ và không ở trạng thái xác minh, có test regression riêng.
- Vite worktree baseline phải được phép đọc PDF worker từ node_modules gốc. Chỉ cấu hình worktree tạm, không sửa cấu hình ứng dụng. Ảnh desktop đợi PDF render thật.
- Bộ trình duyệt có các kỳ vọng tiêu đề và hình thức ngoại lệ cũ, đã chỉnh theo hành vi mới. Không bỏ kiểm thử quyền.

## Log và môi trường cục bộ

Logs `.openai/p05/`: api-pg-test.log, web-test.log, agent-test.log, tooling.log, build.log, lint.log, security.log, restore.log, full-browser.log, capture.log.
Một số log đầu nằm `.openai/p04/p05-*.log`, chỉ lịch sử chạy thử.
Runtime task dùng API 8081, Agent 8090, PG17 55436. Containers `pyneath-contextual-agent`, `pyneath-contextual-pg17` và PostgreSQL 17-alpine thử ban đầu `pyneath-contextual-pg` (55435). Không dùng dữ liệu production. Backup test gồm `pyneath_test_p05`/`pyneath_test_restore` từ dump dữ liệu local.

Migration 0003 yêu cầu không có nhiều con cho cùng parent. Cần kiểm tra dữ liệu cũ trước phát hành. Không tự dọn hoặc xóa nhánh phiên cũ. Không chạy migration staging/production trong task này.
