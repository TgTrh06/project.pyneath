# P04 · Checkpoint triển khai

Người dùng duyệt toàn bộ P04 Smart Review và điều kiện trình duyệt, frontend/backend/contracts/Agent, migration cộng thêm, checkpoint, kiểm thử, Master Plan, ảnh trước/sau và draft PR vào develop. Không merge nhánh đích hoặc deploy. Một agent, không thay dữ liệu production/staging. Theo yêu cầu tên nhánh không có tên agent hoặc số giai đoạn, nhánh là feat/smart-review (đổi tên local trước khi push), bắt đầu từ develop 0d61d8d; main đã phát hành P03 tại 235dc43, không đồng bộ main ngược trong phạm vi này.

## Mốc

- C0 baseline/thiết kế: đã chụp 8 ảnh trước tại .openai/p04; giữ PDF thật và fallback hình học P03, quyền Admin tự/trực tiếp duyệt.
- C1 contracts/migration/storage: đã thêm contracts và migration 0002, review_ledger/policy floor/exception codes; cập nhật dòng hàng giữ ID. Chưa chạy trên môi trường remote.
- C2 API/Agent: đã nối review scoped, receipt operationId, khóa bundle/policy, kiểm tra phiên, Agent lỗi không fallback; đã kiểm chứng tranh chấp trên PostgreSQL riêng.
- C3 Smart Review UI: đã nối bộ lọc bắt buộc/gợi ý/tất cả/đã xác nhận, chọn tài liệu, xem nguồn, xác nhận/sửa/hoàn nguyên/nhóm; đã kiểm chứng browser sáng/tối, desktop/mobile.
- C4 chính sách tổ chức và mức cá nhân: API/preferences clamp sàn, PATCH không nhận mức thấp hơn; Admin chỉnh floor và mã ngoại lệ.
- C5 trình/ngoại lệ: đã nối eligibility vào trình và quyết định, căn cứ Admin riêng, không bỏ qua OCR/risk/giải trình/nguồn; đã kiểm chứng unit/API/luồng thật.
- C6 queue/metrics/legacy: queue dùng cùng projection từ truy vấn theo lô, tỷ lệ thiếu baseline null và loại khỏi trung bình; dữ liệu gốc/confirmation lịch sử không backfill giả.
- C7 kiểm thử/ảnh/Master Plan/draft PR: hoàn tất cục bộ: web 78 + 2 boundary, tooling 38, API/PG 66, Agent/Tesseract 30, Chromium 35; ảnh/tài liệu sẵn sàng; mở draft PR develop từ nhánh feature sau commit.

## Quy tắc

Rà soát theo tài liệu/trường/dòng; xác nhận đúng không sửa confidence/giá trị gốc. Ngưỡng tổ chức mặc định 85%, cá nhân chỉ nhắc bổ sung. Critical/cảnh báo xác nhận riêng, nhóm atomic. Mỗi thao tác có operationId và phiên; kết quả đánh giá cũ không được ghi. Tỷ lệ theo các giá trị hiện khác baseline, không theo số lần sửa; thiếu baseline không gán 0%. Không tự sinh xác nhận/người trình hoặc sửa quyết định lịch sử. Ngoại lệ cần policy, căn cứ và lý do, không gỡ blocker OCR/rủi ro/thiếu nguồn. P05 mở rộng trả nội bộ/xác minh rủi ro; P06 upload bằng chứng mới.

## Tiếp tục

Đọc git status, checkpoint này và .openai/p04 (logs/ảnh ignored). Cập nhật mốc sau mỗi phần; không reset công việc hoặc lược bớt phạm vi. Bàn giao draft PR develop với đầy đủ validation, dừng trước merge/deploy.

## Tiếp tục kiểm thử đang chạy

Container riêng pyneath-smart-review-pg ở 127.0.0.1:55439, DB pyneath_test có marker application_name=pyneath-test-suite. Không dùng DB cũ hay cloud. Image pyneath-smart-review-test có Tesseract vie/eng. Logs .openai/p04/{api-pg-test,review-unit-test,agent-test,web-test}.log. Ảnh trước không sửa lại. Khi xong dọn đúng container của tác vụ.

## C7 · Kết quả trước khi mở PR

- Tooling 38; API/PostgreSQL 66/66 không skip; web 78 + 2 boundaries; Agent/Tesseract 30. Lint/build qua; audit unknown rỗng, không sửa ngoại lệ đã chấp nhận.
- Chromium toàn bộ 35/35, gồm ca ngoại lệ bổ sung: Admin xác minh qua UI, kế toán trình qua UI, Admin duyệt ngoại lệ qua UI; audit ba sự kiện riêng. Lượt kết hợp cuối đã qua; CI theo dõi trên draft PR.
- 8 cặp ảnh đã chụp, đã xem sáng desktop/tối mobile, PDF raster thực. Trang evidence/smart-review/compare.html và toàn bộ ảnh nằm trong tài liệu để reviewer mở được sau checkout.
- Master Plan cùng luồng/màn hình/kiến trúc/lộ trình/AC/decision log đã cập nhật; gỡ những câu cũ mâu thuẫn quyền Admin P02.1.
- Sau kiểm tra cuối, commit/push nhánh feature và mở draft develop. Số PR/CI tra bằng `gh pr list --head feat/smart-review` và `gh pr checks`; trạng thái bàn giao cuối lưu thêm tại .openai/p04/handoff.json. Không merge/deploy.

Snapshot Drizzle 0002 được sinh từ schema và kiểm tra không drift; delta đúng ba cột cùng một constraint. Luồng live giữ nguyên bảo vệ auth; hai ca native chạy tuần tự và chờ cửa sổ auth dùng chung IP trước ca ngoại lệ.

## Điểm tiếp tục khi gián đoạn

Mã và tài liệu đã hoàn tất các mốc C0–C6 và kiểm thử C7 cục bộ. Không tạo nhánh mới hoặc OCR lại dữ liệu lịch sử. Dùng git status/log trên feat/smart-review, tra draft PR theo head này và kiểm tra CI của đúng HEAD. Nếu CI đỏ, chỉ sửa lỗi trên feature rồi chạy lại kiểm tra liên quan. Dừng trước merge/deploy. Sau bàn giao, chỉ dọn hai container pyneath-smart-review-agent/pyneath-smart-review-pg của tác vụ; giữ ảnh và logs.


## Rà soát nhãn tương thích trước bàn giao

Sau khi mở draft #22, kiểm tra bổ sung thấy bộ lọc giải trình nội bộ và header NCC còn suy Chờ duyệt từ status máy. Đã đồng bộ chúng với workflowState/proposedBy/reviewRequiredCount, bổ sung hai ca browser cho Kế toán/Admin. Vẫn cùng phạm vi P04 và cùng nhánh; theo dõi CI của HEAD mới trước bàn giao. Không merge/deploy.
