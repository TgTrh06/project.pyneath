# Checkpoint đưa Pyneath lên develop

Người dùng duyệt đồng bộ/rà soát develop, commit các thay đổi UI/UX và CI/CD đã duyệt, kiểm thử, push thông thường lên develop và theo dõi CI. Không force-push, không merge main, không chạy CD staging thủ công.

Remote tên github, URL cũ project.beneath-the-pine chuyển tới TgTrh06/project.pyneath. Đã fetch develop/main/feat. github/develop 1a5b51d là tổ tiên của HEAD 8b3e651, đi trước 20 commits nền tảng trước đợt UI/UX hiện tại. Có thể fast-forward, không viết lại lịch sử. Nhánh local đang feat/invoice-reconciliation.

Đã đạt pnpm lint, pnpm build, 78 web unit + 2 cấu trúc, 47 API tests (3 skip do DB), 27 Python tests (1 skip Tesseract local). Tooling 22 đạt. Audit không có unknown, giữ các development exceptions hiện có, gồm một critical Vite đã được chấp nhận trong repo. Không sửa hay mở rộng audit exceptions.

Chromium mock regression đạt 30/30, log .openai/develop-browser.log. Docker Desktop ban đầu chưa chạy, đã khởi động để kiểm tra DB/stack cô lập local. PostgreSQL 17 container pyneath-develop-ci-pg tại 127.0.0.1:55439, DB pyneath_ci riêng; API/Postgres tests đạt 50/50, 0 skip. Agent container pyneath-develop-ci-agent tại 127.0.0.1:58090 có Tesseract eng/vie; Python đạt 28/28, 0 skip. Không kết nối DB staging/production.

Rà soát live E2E cũ theo đúng hành vi P02/P03: bỏ kỳ vọng cho S2 trình/override khi còn blocker, không yêu cầu khung OCR giả, cập nhật tên trang Admin và xác nhận quyết định. Ca hợp lệ chọn PO/GRN rõ ràng; chứng từ PO/GRN PDF không tự tạo liên kết bản ghi. Sửa nút Trình duyệt Kế toán: dùng proposedBy và approvalBlockers, cho phép trình hồ sơ khớp chưa có người trình; chặn khi đã trình hoặc bằng chứng chưa đạt. PdfPage kiểm tra disposed sau lazy import trước khi gọi getDocument, tránh tải tài liệu đã rời màn hình; có regression giữ module rồi unmount. Gate 5 chạy thêm bốn suite design-system/navigation/toolbar/workspace cùng landing/live, 2 workers.

Kiểm chứng cuối local đạt 32/32 Chromium với PYNEATH_E2E_LIVE=1, gồm luồng PostgreSQL/Agent thật, RBAC, phê duyệt trực tiếp, trình bởi Kế toán, tự duyệt Admin, chặn hồ sơ thiếu bằng chứng, OCR, giải trình, xuất nhật ký, responsive và Axe. Log .openai/develop-final-browser.log. Web lint/build đạt sau bản sửa PdfPage; unit 78+2, tooling 22, API/Postgres 50, Python Docker 28 đạt. Actionlint 1.7.12 đạt cả hai workflow. Không phát hiện chữ ký token/private key trong thay đổi mới bằng quét mẫu; không coi đây là chứng minh không có secret.

Đã kiểm tra CD trên nhánh mặc định main hiện chỉ trigger push main/workflow_dispatch, không workflow_run. Push develop sẽ chạy CI và có thể Vercel Git Preview, chưa tự deploy Railway staging theo CD mới.

Checkpoint ghi trước commit/push. Thay đổi P01–P03, CI/CD và rà soát đã được stage; sẽ commit trên nhánh tính năng rồi fast-forward local develop (đã xác nhận là tổ tiên), push github develop thông thường. Không thay main hoặc viết lại lịch sử. Tiếp tục bằng git status/log và gh run list --repo TgTrh06/project.pyneath --branch develop; xác định CI đúng HEAD. Kết quả kiểm thử .openai/develop-*.log; kết quả publish/CI sau commit lưu .openai/develop-publish-result.json để không cần tạo commit mới chỉ ghi mã commit của chính nó. Theo dõi CI đến hoàn tất và sửa lỗi trong phạm vi đã duyệt nếu có. Dừng trước CD thủ công.
