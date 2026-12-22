# 05 · Đặc tả màn hình

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Bản đồ điều hướng](03-information-architecture.md) · [Luồng F01–F06](04-user-flows.md)

Mã M dùng cho đối chiếu phạm vi và kiểm thử. Các phác thảo mô tả thứ tự đọc và vị trí tương đối. Số liệu chỉ minh họa. Tên tệp bên dưới tính từ [apps/web/src](../../apps/web/src).

## M01–M03 · Từ trang giới thiệu đến lần làm việc đầu tiên

| Màn hình và tệp | Thứ tự nội dung | Hành động và tình huống đặc biệt |
|---|---|---|
| M01 · `features/landing/LandingPage.tsx` | Nền xanh thông, tiêu đề serif, minh họa sản phẩm nối sang nền giấy. Tiếp theo là tình huống sai lệch, quy trình tương tác, giá trị theo vai trò, kiểm soát, FAQ và chân trang. | “Đăng ký doanh nghiệp”, “Tìm hiểu quy trình”, “Đăng nhập”. Đã có phiên thì vào không gian của mình. Demo chỉ ở đường dẫn riêng và liên kết chân trang phù hợp. |
| M02 · `features/auth/AuthView.tsx` | Máy tính chia vùng thương hiệu và biểu mẫu. Trên điện thoại ưu tiên form. Đăng nhập email và mật khẩu. Đăng ký chia hai bước theo F01. | Nhãn ngoài ô, hiện/ẩn mật khẩu, lỗi cạnh trường, focus trường đầu sai. Ngăn gửi trùng, không xóa dữ liệu hợp lệ khi lỗi. |
| M03 · `features/admin/AdminConsoleView.tsx` và `features/showcase/ShowcaseView.tsx` | Tổ chức mới có danh sách tiến độ, đường tới từng việc và “Để sau”. Demo là màn hình riêng chứa S1–S6 và khởi tạo tổ chức đánh giá. | Phân biệt rõ hai môi trường. Không dùng tài khoản hay số liệu minh họa làm dữ liệu thật. Giữ khả năng tải bộ mẫu. |

Trang giới thiệu dùng minh họa hoặc ảnh sản phẩm đã loại thông tin riêng. Không công bố tuyên bố hiệu quả, chứng nhận hay con số khách hàng chưa được kiểm chứng. Khi tắt chuyển động vẫn đọc được toàn bộ quy trình.

## M04–M06 · Kế toán

**M04 · Hàng đợi** — `features/accountant/AccountantQueuePage.tsx`. Hiển thị số hồ sơ cần xử lý, rủi ro cao, sẵn sàng trình và chờ duyệt kèm phạm vi đếm. Các số dẫn tới bộ lọc tương ứng. Danh sách ưu tiên giữ tên nhà cung cấp, mã và phiên bản, số hóa đơn, số tiền khi có, nguyên nhân, lần cập nhật và thao tác tiếp theo. Tỷ lệ sửa chuyển thành cột tùy chọn. Phân biệt “Chưa có hồ sơ”, “Không khớp bộ lọc” và “Chưa tải được hồ sơ”.

**M05 · Hybrid Workspace** — `features/accountant/AccountantBundleDetailPage.tsx` và `shared/components/documents/`.

```text
← Danh sách   HD-00128 · v2   Minh Phát       48.500.000 ₫       3/12   ‹ ›
┌───────────────────────────────────┬─────────────────────────────────────┐
│ Hóa đơn   Đơn hàng   Phiếu nhập   │ Cần xử lý (2)   Tất cả   Trao đổi  │
│ Tên tệp · Trang 1/2 · Thu phóng   │ Cần xác minh tài khoản             │
│                                   │ Đơn giá lệch +10%                  │
│       Bản gốc có thể đọc          │ Đơn hàng 120.000 ₫                 │
│       với vùng đang chọn          │ Hóa đơn  132.000 ₫                 │
│                                   │ Dung sai 3% · Xem căn cứ           │
└───────────────────────────────────┴─────────────────────────────────────┘
Còn 1 điều kiện bắt buộc       Kiểm tra ngay   Yêu cầu giải trình   Trình duyệt
```

- Hàng đầu có mã, phiên bản, đối tác, giá trị và điều hướng theo bộ lọc. Hai vùng có thể thay đổi tỷ lệ và phục hồi mặc định. Thanh cuối không che trường đang focus.
- Chọn cảnh báo đổi đúng tệp và trang nếu có căn cứ. Chọn vùng đã liên kết đưa tiêu điểm về đúng dữ liệu. Với ánh xạ mơ hồ, yêu cầu chọn hoặc mở tệp. Xem được bản gốc cả khi lớp định vị không dùng được.
- Bảng dòng hàng giữ mô tả, đơn vị, lượng đặt, lượng nhận, lượng trên hóa đơn, giá và sai lệch. Xem đầy đủ cả dòng chưa ghép. Không coi ô trống là số 0.
- Màn hình hẹp có Kết quả, Chứng từ, Trao đổi. Giữ cùng trường và phiên bản khi chuyển tab. Không dồn hai bảng thu nhỏ vào cùng hàng.

**Q30 và Q32 · Hành động tại M04–M05.** Cho kế toán xem chênh lệch, ngưỡng, nguồn và bước tiếp theo. Ưu tiên trạng thái chặn trước các lựa chọn gửi.

| Kết quả | Nhãn hoặc hành động |
|---|---|
| Khớp hoàn toàn hoặc tất cả chênh lệch trong dung sai | “Đã khớp” hoặc “Trong dung sai” cùng trạng thái “Sẵn sàng trình” và nút “Trình duyệt” |
| Vượt dung sai, thuộc loại được phép | “Bổ sung căn cứ” khi thiếu. Hiện “Trình ngoại lệ” khi có căn cứ, lý do và hết chặn. |
| Chưa hoàn tất rà soát, thiếu chứng từ, có cảnh báo chưa xác minh hoặc loại không được phép | Liệt kê từng lý do, mở đúng tác vụ xử lý. Không cho gửi bằng nút hoặc phím tắt. |

Chỉ sau khi máy chủ xác nhận mới chuyển bộ đếm sang “Chờ duyệt” và hiện hồ sơ trong hàng chờ M07 với người trình, thời điểm và loại đề xuất. M07 hiển thị căn cứ và yêu cầu lý do khi duyệt ngoại lệ. Nếu mất phản hồi, tải lại trạng thái trước khi cho gửi lại.

**M06 · Kiểm tra OCR** — `shared/components/reconciliation/OcrInlineEditorCard.tsx`. Chia trường cần xác nhận riêng và trường được chọn theo nhóm. Hiện tiến độ, giá trị đọc, giá trị sửa, trạng thái và nguồn. “Giá trị đúng” và “Sửa dữ liệu” là hai hành động riêng. Khi lưu lỗi giữ nháp đúng trường. Sau khi lưu, phân biệt đang đối chiếu lại với đã hoàn tất. Không cho quyết định dựa trên kết quả cũ.

**Q33 · Hai nhóm việc trên M04–M06.** Ví dụ “Bắt buộc rà soát (2)” và “Gợi ý kiểm tra (3)” có bộ đếm riêng. Hoàn tất hai mục bắt buộc thì có thể trình nếu mọi điều kiện khác đạt. Dùng nhãn chữ, giải thích ngưỡng khi mở chi tiết và loại trường có cảnh báo khỏi thao tác xác nhận nhóm. M09 hiển thị tỷ lệ theo giá trị hiện tại và giữ lịch sử hoàn nguyên.

## M07–M09 · Nội bộ và Admin

| Màn hình | Hành vi chính | Biên cần kiểm tra |
|---|---|---|
| M07 · `AdminApprovalsPage`, `AdminBundleDetailPage` | Lọc chờ quyết định, ngoại lệ, trả về, xác minh. Đọc người trình, số tiền, rủi ro, căn cứ và lịch sử. Hành động thay đổi theo F05. | Hộp xác nhận lặp lại số hồ sơ, phiên bản và hệ quả. Nhãn “Trả về kế toán” khác “Từ chối”. Trên điện thoại luôn xem được bằng chứng trước quyết định. |
| M08 · `AdminMasterDataPage`, `AdminUsersPage`, `AccountantReferencesPage` | Quản lý nhà cung cấp, ngân hàng, danh sách cảnh báo, dung sai, PO, GRN, thành viên. Kế toán có vùng tra cứu theo quyền. | Phân biệt xem và sửa. Đổi nhà cung cấp làm mới tài liệu tham chiếu. Báo rõ dữ liệu chưa lưu, lỗi trùng và thiếu quyền. |
| M09 · `AdminAuditPage`, `AdminMetricsPage` | Tra cứu sự kiện theo nguồn dữ liệu hỗ trợ, xem người và phiên bản. Giữ xác minh chuỗi, xuất dữ liệu theo quyền và chỉ số vận hành. | Cho biết phạm vi thời gian và mẫu số khi có. Phân biệt chưa chạy, lỗi xác minh và kết quả sai khác. Không hiển thị “0%” cho dữ liệu chưa có. |

**M07–M08 · Xác minh và quyết định (Q31).** Sau khi Admin chọn “Lưu kết quả xác minh”, hiển thị “Đang kiểm tra lại” rồi cập nhật danh sách điều kiện. Khi đủ điều kiện, cho phép cùng Admin mở hộp thoại “Phê duyệt” kể cả khi người đó là người trình. Nếu còn chặn, hiển thị lý do và bước tiếp theo. M09 ghi riêng hai mốc xác minh và quyết định, kể cả khi trùng người thực hiện.

## M10–M13 · Tiếp nhận và nhà cung cấp

**M10 · Tạo hồ sơ** — `VendorUploadPage` và `InternalBundleUploadView`. Nhà cung cấp vào thẳng tải tệp. Kế toán và Admin chọn “Nhận diện tự động” hoặc “Thiết lập thủ công”. Khi chọn thủ công, hiển thị nhà cung cấp, đơn hàng và phiếu nhập trước vùng tải. Cả hai đường tới chung màn hình kiểm tra.

```text
Kiểm tra trước khi nộp           2 bộ dự kiến · 1 tệp cần phân loại
[x] Hóa đơn 000128 · PO-128      XML   PDF      Sẵn sàng nộp
[ ] Hóa đơn 000129               XML   PDF      Thiếu chứng từ bắt buộc
Tệp chưa gán  scan_01.pdf        Chọn bộ        Giữ trong nháp
Giữ lại 1 bộ và 1 tệp chưa gán   Lưu nháp       Nộp 1 bộ đã chọn
```

**Q34 · M10–M11.** Lọc “Tất cả”, “Sẵn sàng” và “Cần xử lý”. Chỉ cho chọn bộ hợp lệ. Nếu chưa chọn bộ nào, vẫn cho lưu nháp. Nút nộp đếm toàn bộ lựa chọn kể cả khi đổi bộ lọc. Mỗi lỗi gắn với tệp hoặc bộ. Nếu thiết bị không có camera hoặc từ chối quyền chụp, vẫn chọn được tệp.

Sau xác nhận, hiển thị số bộ thực nhận và phần còn lại, ví dụ “Đã tiếp nhận 16 bộ. Còn 4 bộ trong Bản nháp.” Cho chọn “Xem hồ sơ đã nộp” hoặc “Tiếp tục xử lý”. Tách trạng thái “Đang kiểm tra kết quả” khi mất phản hồi, tránh mời người dùng nộp lại ngay. Nếu lưu nháp thất bại, giữ nội dung trên màn hình và báo rõ phần chưa lưu. Xem F02 về nhóm mơ hồ và lỗi một phần.

**Q35 · Bản nháp trên M10–M11.** Mỗi nháp hiển thị lần chỉnh sửa gần nhất, ngày giờ hết hạn, số bộ còn lại, tệp chưa gán và hai hành động “Tiếp tục xử lý”, “Xóa”. Hiển thị trạng thái “Đang lưu”, “Đã lưu” hoặc lỗi kèm cách thử lại. Chỉ đổi hạn sau khi lưu thay đổi thành công. Khi xóa, yêu cầu xác nhận và làm rõ hồ sơ đã nộp vẫn được giữ.

- Trong 48 giờ cuối của thời hạn 7 ngày, hiện cảnh báo có ngày giờ cụ thể ngay tại nháp, kể cả khi quay lại từ trang chủ.
- Sau 30 phút, nếu nháp vẫn còn hạn, hiển thị “Cần kiểm tra lại trước khi nộp. Tệp của bạn vẫn được lưu.” Kèm nút “Kiểm tra lại”. Không yêu cầu tải lại tệp còn hiệu lực.
- Khi mở đường dẫn đến nháp đã hết hạn, giải thích nháp đã hết hạn và cho tra cứu phần đã nộp theo quyền.

**M11 · Việc cần xử lý** — `VendorBundlesPage`. Nút nộp ở đầu. Hiện yêu cầu cần phản hồi, hồ sơ đang xử lý, đã duyệt, danh sách gần đây và đường xem tất cả. Chưa có hồ sơ thì dẫn thẳng tới nộp. Đã phản hồi thì bỏ khỏi việc chờ nhà cung cấp, giữ mốc trong lịch sử.

**M12 · Chi tiết nhà cung cấp** — `VendorBundleDetailPage`. Hiện mã, số hóa đơn, phiên bản, ngày nộp, số tiền khi có và trạng thái dễ hiểu. Nêu yêu cầu cụ thể trước dòng thời gian. Trạng thái xác minh chỉ hiển thị “Đang xác minh thông tin”. Lịch sử cũ chỉ đọc, có đường tới phiên bản hiện hành.

**M12 → M10 · Thay thế chứng từ gốc (Q36).** Hiện mã hồ sơ và “Đang tạo v2 từ v1”. Với từng tệp, ghi tên, loại, lý do cần thay hoặc căn cứ được giữ, kèm hành động xem tệp. Cho xác nhận nguồn giữ lại trong phạm vi được xem. Nếu thiếu PDF bắt buộc, hiện “Hãy thêm PDF tương ứng với XML mới” cạnh vị trí tải. Tóm tắt số nguồn thay và giữ ngay trên nút “Nộp phiên bản mới”. Khi thành công, mở v2 và giữ liên kết tới v1.

**M05 và M07 · So sánh phiên bản (Q36).** Đặt “So sánh với v1” cạnh số phiên bản v2. Ví dụ dưới đây có hai tệp thay mới là XML và PDF, ba nguồn giữ lại là PO, GRN và biên bản giao nhận. Mỗi giá trị có đường tới đúng nguồn của phiên bản đó.

| Dòng 01 | v1 | v2 | Thay đổi |
|---|---:|---:|---:|
| Số lượng | 10 | 10 | Giữ nguyên |
| Đơn giá | 132.000 ₫ | 120.000 ₫ | −12.000 ₫ |
| Thành tiền | 1.320.000 ₫ | 1.200.000 ₫ | −120.000 ₫ |

Trong lúc xử lý, hiện “Đang đối chiếu lại” và ghi rõ kết quả nào thuộc v1. Chỉ báo đã khớp khi có kết quả v2. Nếu chưa ghép được hai dòng, hiện chúng riêng để kiểm tra. Trên màn hình hẹp, xếp giá trị cũ và mới dưới cùng nhãn. Khi đóng so sánh, trả tiêu điểm về dòng đang xem.

**M13 · Giải trình** — các trang `*ClarificationsPage` và `BundleClarificationPanel`. Hiển thị chủ đề, dòng hàng liên quan, người gửi, giờ, tài liệu và phản hồi. Chỉ gửi bản nháp khi người dùng xác nhận. Tách “Đính kèm bằng chứng” khỏi “Thay thế chứng từ gốc”. Nhãn người nhận đặt sát nút gửi, tránh gửi nhầm ghi chú nội bộ. Trạng thái tệp lỗi có hành động thử lại.

## M14 · Cài đặt và tăng tốc

Giữ `CoreSettingsView`, `PreferencesSettings`, `ThemeSelect` và menu tài khoản. Trình bày lựa chọn giao diện, ngôn ngữ, ngưỡng OCR, mật độ và phím tắt theo ngữ cảnh.

**Q33 · M08 và M14.** Admin đặt “Ngưỡng bắt buộc rà soát” trong chính sách doanh nghiệp ở M08. M14 hiển thị mức này ở chế độ chỉ đọc và cho chọn “Ngưỡng nhắc nhở bổ sung” từ mức đó trở lên. Nêu rõ “Gợi ý cá nhân không chặn trình duyệt”. Nếu chính sách tăng vượt mức cá nhân đã lưu, hiển thị ngưỡng hiệu lực mới và giải thích lý do. Cho phép trở về mức doanh nghiệp.

| Công cụ | Hành vi dự kiến |
|---|---|
| Tìm nhanh | Ctrl/⌘ + K hoặc nút tìm kiếm. Nhóm gần đây, hồ sơ, đối tác, điều hướng và thao tác theo quyền. Mũi tên chọn, Enter mở, Escape trả tiêu điểm. |
| Bộ lọc đã lưu | Đặt tên, chọn lại, đổi tên, xóa và khôi phục mặc định. Thông báo nếu trường không còn được phép. |
| Tùy chỉnh bảng | Chọn cột, đổi thứ tự bằng kéo hoặc nút, chọn mật độ. Giữ cách nhận diện hồ sơ và đường đến hành động. |
| Phím tắt | Đề xuất J/K đổi hồ sơ, [ và ] đổi sai lệch, ? xem trợ giúp. Cho tắt phím đơn. Không chiếm phím khi đang nhập, dùng bộ gõ tiếng Việt hoặc thao tác trong hộp thoại. |
| An toàn khi nhập | Ctrl/⌘ + S chỉ trong trình sửa có hỗ trợ. Không gán phím đơn cho phê duyệt, từ chối hay ngoại lệ. Có nút tương đương trên thiết bị cảm ứng. |

## Trạng thái chung phải dựng thử

Mỗi màn hình có dữ liệu cần kiểm tra khi đang tải, trống, lọc không khớp, dữ liệu dài, lỗi kết nối, hết phiên và thiếu quyền. Tác vụ ghi cần thêm đang gửi, nhận kết quả, lỗi có thể thử lại và xung đột phiên bản. Khi chưa rõ kết quả, cho phép kiểm tra lại trạng thái trước khi gửi tiếp.
## M04, M07, M10 · Điều khiển danh sách P02.2

Ba danh sách dùng [AdaptiveFilterToolbar](../../apps/web/src/shared/components/AdaptiveFilterToolbar.tsx). Tất cả trạng thái chọn đều chỉ chiếm một hàng cùng tìm kiếm. Hiển thị lựa chọn đang dùng trên dropdown nếu không còn ở ngoài. Nhóm chính đếm hồ sơ duy nhất, bộ lọc nguyên nhân được phép giao nhau. Popup giới hạn chiều cao theo khoảng trống và cuộn tới mục cuối. Xem [đặc tả P02.2](12-p02.2-adaptive-toolbar.md) và ảnh trong .openai/p02.2/.


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.
