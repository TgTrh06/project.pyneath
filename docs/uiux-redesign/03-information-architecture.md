# 03 · Kiến trúc thông tin và điều hướng

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Luồng nghiệp vụ](04-user-flows.md) · [Màn hình](05-screen-specifications.md)

## Bản đồ điều hướng

Giữ cơ chế địa chỉ theo hash trong [routePaths.ts](../../apps/web/src/app/routePaths.ts), [router.ts](../../apps/web/src/app/router.ts) và [App.tsx](../../apps/web/src/app/App.tsx). Các địa chỉ trong bảng là điểm vào hiện có. Đề xuất nâng cấp nội dung ngay tại đó để bảo toàn dấu trang.

| Phạm vi | Điểm vào | Nội dung và ưu tiên |
|---|---|---|
| Công khai | `#home`, `#features`, `#workflow`, `#security-faq` | Giá trị, minh họa, quy trình, câu hỏi, đăng ký và đăng nhập |
| Tài khoản | `#login`, `#register`, `#settings` | Truy cập, tạo doanh nghiệp, tùy chọn cá nhân |
| Đánh giá | `#demo` | Kịch bản S1–S6 và môi trường đánh giá tách biệt |
| Nhà cung cấp | `#vendor/bundles` | Việc cần phản hồi, hồ sơ gần đây, danh sách và tiến trình |
| Nhà cung cấp | `#vendor/upload`, `#vendor/clarifications` | Nộp tự động và yêu cầu từ doanh nghiệp |
| Kế toán | `#accountant/queue` | Hàng đợi ưu tiên và bộ lọc đã lưu |
| Kế toán | `#accountant/upload`, `#accountant/clarifications`, `#accountant/references` | Tạo giao dịch, làm rõ, tra cứu đơn đặt hàng và phiếu nhập |
| Admin · Phê duyệt | `#admin/approvals`, `#admin/clarifications`, `#admin/upload` | Hồ sơ chờ quyết định, yêu cầu làm rõ và tạo giao dịch nội bộ |
| Admin · Quản trị | `#admin/metrics`, `#admin/audit`, `#admin/master-data`, `#admin/users` | Vận hành, kiểm toán, danh mục, cấu hình và thành viên |
| Chi tiết | `#vendor/bundles/:id`, `#accountant/bundles/:id`, `#admin/bundles/:id` | Cùng mã hồ sơ, cách trình bày và dữ liệu theo quyền |

**Q34 · Bản nháp.** Đặt lối vào Bản nháp tại màn hình nộp của cả ba vai trò. Nhà cung cấp cũng có thể tiếp tục từ trang chủ. Hiện số bộ chưa gửi và số tệp chưa gán riêng. Không tính bản nháp vào hồ sơ đã nộp, hàng đợi kế toán hoặc số hồ sơ chờ duyệt.

Giữ `#vendor`, `#accountant`, `#admin` và các liên kết chi tiết rút gọn mà ứng dụng đang nhận. Khi vào từ thông báo hoặc liên kết trực tiếp, ưu tiên đích hợp lệ sau đăng nhập. P02 giữ nguyên địa chỉ trong lúc yêu cầu đăng nhập lại. Khi phiên hết hạn, cùng tài khoản có thể tiếp tục tại đích cũ. Trong cùng phiên trang, nếu danh tính, tổ chức hoặc vai trò thay đổi, ứng dụng chuyển về điểm vào mặc định. Liên kết ngoài quyền cũng quay về điểm vào mà không tải màn hình bị chặn.

**Điểm vào P02.** Nhà cung cấp vào Hồ sơ đã nộp, kế toán vào Hàng đợi đối chiếu, Admin vào Hồ sơ phê duyệt. Admin vẫn mở được liên kết kế toán hiện có. Nút chuyển không gian dẫn tới `#admin/approvals` hoặc `#admin/metrics`. Menu tài khoản chứa Trang chủ Pyneath, giao diện, cài đặt và đăng xuất. Khi mở hồ sơ, đường dẫn hiển thị mã và phiên bản sau khi tải thành công.

## Hai không gian của Admin

```text
Admin
├── Phê duyệt
│   ├── Chờ quyết định · Ngoại lệ · Đã trả về
│   ├── Giải trình và xem bằng chứng
│   └── Tạo giao dịch
└── Quản trị
    ├── Vận hành · Kiểm toán
    ├── Nhà cung cấp · Ngân hàng · Xác minh
    ├── Đơn đặt hàng · Phiếu nhập · Dung sai
    └── Thành viên
```

Các nhánh mới là cách nhóm chức năng hoặc bộ lọc dự kiến. Tạo địa chỉ mới chỉ khi cần mở trực tiếp một tác vụ. Khi chọn một liên kết hiện có, hiển thị đúng không gian và đánh dấu mục đang chọn. Admin có thể tự duyệt hồ sơ mình trình khi đủ điều kiện.

Người đăng ký mới thấy danh sách thiết lập của tổ chức. Admin quay lại thấy công việc phê duyệt và đường vào Quản trị. Không bắt buộc hoàn thành toàn bộ danh sách mới được điều hướng.

## Quyền và dữ liệu

| Hành động | Nhà cung cấp | Kế toán | Admin |
|---|---|---|---|
| Nộp tự động | Trong phạm vi nhà cung cấp của phiên | Theo tổ chức | Theo tổ chức |
| Chọn thủ công nhà cung cấp, PO, GRN | Không | Có | Có |
| Giải trình | Chủ đề được chia sẻ thuộc hồ sơ của mình | Yêu cầu và xử lý | Yêu cầu và xử lý |
| Phiên bản (Q36) | Từ hồ sơ của mình, xem tệp được chia sẻ và xác nhận bộ nộp lại | So sánh nguồn, số liệu và kết quả trong hồ sơ được phép xem | So sánh hai phiên bản ngay tại chi tiết phê duyệt theo quyền |
| Xác nhận OCR | Không | Có khi hợp lệ | Theo quyền nội bộ hiện có |
| Ngưỡng OCR (Q33) | Không đặt chính sách doanh nghiệp | Đặt mức nhắc riêng từ ngưỡng doanh nghiệp trở lên | Đặt ngưỡng doanh nghiệp trong Quản trị, chỉnh nhắc riêng trong Cài đặt cá nhân |
| Trình thường (Q30, Q32) | Không | Khớp hoặc trong dung sai, hết chặn | Admin được trình hoặc duyệt trực tiếp khi đủ điều kiện |
| Trình ngoại lệ (Q32) | Không | Phải có căn cứ, lý do, được phép và hết chặn | Được trình hoặc quyết định khi đủ căn cứ và chính sách |
| Ghi kết luận xác minh rủi ro | Không | Không | Ghi căn cứ và kết luận cho đúng hồ sơ, phiên bản |
| Quyết định (Q31) | Không | Không | Có thể là Admin đã xác minh, có thể trùng người trình và phải đủ điều kiện duyệt |
| Cấu hình, quản lý thành viên | Không | Không | Có |
| Nhật ký | Chỉ mốc được chia sẻ | Giữ phạm vi API hiện có | Xem, kiểm tra và xuất theo quyền |

Tách quyền đọc API với nơi đặt menu. Không mở rộng quyền chỉ vì một lệnh xuất hiện trong tìm kiếm. Phản hồi dành cho nhà cung cấp phải loại lý do nội bộ, ghi chú xác minh, cảnh báo chi tiết và thông tin không được chia sẻ ngay ở máy chủ.

## Hành vi theo thiết bị

| Ngữ cảnh | Điều hướng | Vùng làm việc |
|---|---|---|
| Laptop và desktop | Từ 1200 px, mặc định rộng 240 px. Từ 1024 đến 1199 px, mặc định thu còn 64 px. Ghi nhớ lựa chọn theo tổ chức và tài khoản trên trình duyệt. Tự thu trong chi tiết, cho mở tạm và phục hồi khi thoát. | Hai cột khi đọc được cả hai, điều chỉnh được bằng chuột và bàn phím |
| Tablet ngang / dọc | Dưới 1024 px, menu trượt giữ tiêu điểm khi mở. Escape đóng menu và trả tiêu điểm cho nút mở. | Hai cột nếu đủ chỗ, chuyển tab khi hẹp, giữ trường đang chọn |
| Điện thoại | Tác vụ chính dễ chạm, menu cho mục phụ. Dưới 768 px, nhà cung cấp có thanh dưới gồm Hồ sơ, Nộp tệp, Trao đổi, Tôi. | Chụp hoặc chọn tệp, xem tiến trình, trả lời và duyệt có xác nhận. So sánh lần lượt qua tab. |

Ưu tiên theo công việc. Chưa có quyết định bỏ chức năng hiện có trên mobile. Không để thao tác bắt buộc chỉ thực hiện được bằng rê chuột, kéo thả hoặc phím tắt.

## Duy trì ngữ cảnh

P02 phục hồi đường dẫn và lựa chọn thanh bên. Các yêu cầu về bộ lọc, vị trí đọc và kết quả bên dưới tiếp tục từ P03 và P08.

1. Ghi nhớ nguồn mở hồ sơ, từ khóa, bộ lọc, sắp xếp, trang, mã dòng, vị trí cuộn và tiêu điểm trong phiên. Không lưu bản sao hồ sơ để phục hồi giao diện.
2. Khi quay lại từ chi tiết, tải kết quả mới theo phạm vi ban đầu. Nếu dòng đã rời bộ lọc, đưa tiêu điểm tới dòng kế tiếp hoặc tiêu đề danh sách trống và thông báo lý do.
3. Chuyển hồ sơ bằng phím hoặc nút dùng đúng tập kết quả hiện tại. Trước khi rời bản đang sửa, cho phép lưu, bỏ thay đổi hoặc ở lại. Không mang dữ liệu nháp sang hồ sơ khác.
4. Đổi tài khoản, tổ chức hoặc mất quyền phải làm mới danh sách, kết quả tìm kiếm và trạng thái tạm. Chỉ phục hồi tùy chọn của đúng người dùng.
## Nhóm công việc P02.2

Admin và Kế toán có Tất cả, Cần xử lý, Chờ duyệt, Đã hoàn tất. Nhà cung cấp có Tất cả, Cần phản hồi, Đang chờ, Đã hoàn tất. Dropdown nhóm các lý do chi tiết, chọn một điều kiện thay lựa chọn cũ. Không tạo tuyến mới. KPI giữ tổng trong phạm vi tài khoản. Badge theo tìm kiếm trước bộ lọc. Xem [phân loại theo vai trò](12-p02.2-adaptive-toolbar.md).


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.
