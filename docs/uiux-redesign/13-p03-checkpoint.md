# P03 · Checkpoint bàn giao

Người dùng duyệt A, toàn bộ P03 gồm pdfjs-dist, checkpoint, kiểm thử, Master Plan và ảnh. P02.2 đã được duyệt. Một agent, bảo toàn worktree P01/P02/P02.1/P02.2. Dừng để đánh giá trước P04.

## Tiến độ

| Mốc | Kết quả |
|---|---|
| C0 | Đã ghi phạm vi. Lần chụp trước lỗi do mock session thiếu trường. Đã khôi phục bốn ảnh Kế toán từ ba tệp Git gốc, phục hồi đầy đủ tệp đang sửa sau khi chụp. Admin không có ảnh trước. |
| C1 | PDF thật hai trang render được. pdfjs-dist 6.5.438 và worker nội bộ. |
| C2 | Metadata nguồn tọa độ qua Python/contracts/JSONB hiện có. API summary thêm số tiền nullable từ evidence theo lô. Không migration. |
| C3 | Hàng đợi, lý do, KPI kế toán có lọc, giữ ngữ cảnh theo tổ chức/tài khoản/vai trò. Trở về tải lại danh sách, giữ focus hoặc chuyển dòng/tiêu đề khi rời bộ lọc. |
| C4 | Workspace chung Admin/Kế toán, chia cột 55/45, phím/kéo, mở rộng, chuyển vùng mobile, thanh hành động. |
| C5 | Bảng PO/GRN/hóa đơn, dòng chưa ghép, nguồn hai chiều khi đủ căn cứ. Trường hợp thiếu/mơ hồ giữ bản gốc. |
| C6 | Hồi quy quyền và điều hướng. OCR draft giữ qua tab, rời trang có thể hủy, sửa chính xác tài liệu hóa đơn chính. |
| C7 | Kiểm thử, ảnh, compare và Master Plan hoàn thành. Giới hạn môi trường ghi bên dưới. |

## Kiểm chứng

| Phạm vi | Kết quả và log trong .openai/p03 |
|---|---|
| Web lint | Đạt, 125 tệp, web-lint.log |
| Web unit và cấu trúc | 78 unit và 2 cấu trúc đạt, web-test.log |
| Frontend build | Đạt, web-build.log. PDF tải động 452 kB, worker 1272 kB, main khoảng 864 kB chưa gzip. Còn cảnh báo chunk lớn. |
| API tests | 47 đạt, 3 skipped cần môi trường riêng, api-test.log |
| API build | Đạt, api-build.log |
| Python extractor/engine | 8 đạt, 1 skipped OCR phụ thuộc Tesseract, python-test.log |
| Chromium hồi quy | 26 đạt, chromium.log, gồm P02.1/P02.2 và Workspace lúc đó |
| Workspace cuối | 18 lượt đạt, workspace-final-all.log, 6 tình huống trên ba engine |
| Ảnh | 28 ảnh sau, 4 ảnh trước khôi phục, after-results.json không tràn ngang ở 320/390/768/1024/1366/1920/2560, sáng/tối, Admin/Kế toán |
| Trang so sánh | compare.html, minh bạch ảnh trước thiếu và nguồn khôi phục |

## Tệp chính

Web gồm AccountantQueuePage, AccountantWorkbenchView, AccountantBundleDetailPage, AdminApprovalsPage, AdminConsoleView, AdminBundleDetailPage, router, privateDrafts, index.css, BundleDetailHeader, XmlPdfPreviewer, OcrBoundingBoxViewer, PdfPage, evidence, HybridWorkspace, ReconciliationResults, QueueNavigator, queueContext và OcrInlineEditorCard. Contracts reconciliation, API reconciliation.service, Python models/document_extractor và test extractor. Dependency web/package.json và pnpm-lock.yaml. Kiểm thử workspace.spec.ts, evidence.test.ts và fixtures p03. Tài liệu 00,02,03,05,06,07,08,09,13,14.

## Giới hạn và lựa chọn triển khai

Trình duyệt dùng API mô phỏng và PDF xác định, chưa chứng minh toàn bộ stack OCR trực tiếp hoặc PostgreSQL thật. Không có môi trường DB thử nghiệm được cấu hình cho ca đó. Một ca Tesseract bản địa bị bỏ qua. Các lần chạy thử có lỗi đã giữ trong log cũ, workspace-final-all.log là kết quả cuối sau sửa selector và tách output để tránh xung đột artifact.

Giữ các tab inspector hiện có, bổ sung Cần xử lý/Tất cả bên trong, thay cho việc thay hẳn cấu trúc tab. Bộ chỉnh OCR tiếp tục hóa đơn chính, rà soát theo từng trường/tài liệu thuộc P04. Tọa độ cũ, quay hoặc mơ hồ không được tô. Mở tệp gốc luôn có. API currency trả null nếu summary không có căn cứ. Ảnh trước chỉ Kế toán, từ Git gốc, không tuyên bố là ảnh chụp P02.2 đang chạy nguyên trạng.

## Tiếp tục

Đọc phản hồi mới của người dùng, git status và tài liệu 14-p03-hybrid-workspace.md. Không reset thay đổi chưa commit của các giai đoạn trước. Không chạy lại C0–C7 nếu chỉ yêu cầu xem kết quả. Việc sửa P03 trong phạm vi phản hồi tiếp theo cần theo yêu cầu người dùng, P04 cần kế hoạch và phê duyệt riêng. Chưa triển khai production, chạy migration hoặc thay chính sách phê duyệt.
