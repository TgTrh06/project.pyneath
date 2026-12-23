# 07 · Lộ trình triển khai và kiểm soát thay đổi

**Cập nhật P02.1 đã duyệt.** [Admin Workspace & Authority](10-p02.1-admin-workspace.md) ghi nhận 17 quyết định mới, thay thế quy định cấm tự duyệt và chỉ kế toán được trình. Admin được trình, tự duyệt hoặc duyệt trực tiếp khi đủ điều kiện. Quản trị đứng bên trái và là điểm vào lần đầu. Phạm vi triển khai theo Q17B.

[Trở về kế hoạch](00-master-plan.md) · [Kiến trúc](06-technical-architecture.md) · [Ca nghiệm thu](08-acceptance-criteria.md) · [Câu hỏi mở](09-decision-log.md)

Đây là thứ tự đề xuất cho công việc sau khi được duyệt. Mỗi mục ghi rõ kết quả, phần cần sửa, phụ thuộc, cách kiểm tra và xử lý khi có lỗi. Đường dẫn rút gọn dùng `web` cho [apps/web/src](../../apps/web/src), `api` cho [apps/api/src/modules](../../apps/api/src/modules), `contracts` cho [packages/contracts/src](../../packages/contracts/src) và `agent` cho [dịch vụ đối chiếu](../../services/agent-service/app/reconciliation).

## Đường đi ngắn nhất để kiểm chứng thiết kế

```text
P01 Hệ thống thiết kế → P02 Khung ứng dụng → P03 Xem và đối chiếu
                                                ↓
                         P05 Quyết định ← P04 Rà soát và điều kiện
                               ↓
                         P06 Nộp và giải trình → P07 Trang công khai, bắt đầu sử dụng
                                                ↓
                            P09 Nghiệm thu ← P08 Tăng tốc thao tác
```

Sơ đồ thể hiện thứ tự bàn giao. P07 có thể chuẩn bị phần công khai sau P01–P03. Tiến độ thiết lập cần dữ liệu thật từ P05–P06. P08 cần cấu trúc bảng và quyền từ P02–P05. Bảo toàn bộ lọc cơ bản từ P03, bổ sung lưu và tùy chỉnh ở P08.

### P01 · Nền tảng thương hiệu và thành phần

**Kết quả.** Dùng cùng một bảng mẫu hàng đợi, cảnh báo, nút, trường nhập và hộp thoại để đánh giá hai chủ đề trước khi nhân rộng.

- Đối chiếu `web/index.css`, `shared/theme`, `shared/lib/motion.ts`, `shared/components/ui`, `brand`, `icons` và `apps/web/public`. Kiểm kê màu cố định, trạng thái focus, alias cũ và font sẵn có.
- Đặt biến ngữ nghĩa, hoàn thiện trạng thái thành phần rồi kiểm tra tiêu đề tiếng Việt dài, tiền, mã và mật độ. Dùng font dự phòng nếu chưa duyệt tài nguyên mới. Tránh thêm tuyến demo công khai để thử thành phần.
- **Kiểm tra** AC01–AC03. **Quay lui** giữ alias đang dùng và tách thay đổi biến khỏi thay đổi bố cục. Rủi ro chính là biến dùng chung làm giảm tương phản trên trang chưa chuyển.

### P02 · Khung ứng dụng và điều hướng

**Phụ thuộc P01.** Chuyển `web/app/AppLayout.tsx`, `App.tsx`, `router.ts`, `routePaths.ts`, `UserMenuPopover.tsx` và các màn hình gốc của ba vai trò. Tách hai vùng Admin theo tuyến. Giữ địa chỉ cũ, điểm vào theo vai trò, điều hướng cảm ứng và khôi phục sidebar.

**P02-A** dùng [AppSidebar](../../apps/web/src/app/navigation/AppSidebar.tsx) và [useSidebarState](../../apps/web/src/app/navigation/useSidebarState.ts) cho thanh bên và menu cảm ứng. [useAppSession](../../apps/web/src/app/useAppSession.ts) quyết định đích trước khi kết xuất màn hình nghiệp vụ.

**P02-B** kiểm tra người trình trên [giao diện quyết định](../../apps/web/src/features/admin/AdminBundleDetailPage.tsx) và [dịch vụ đối chiếu](../../apps/api/src/modules/reconciliation/application/reconciliation.service.ts). Khóa hàng trong giao dịch khi trình và quyết định. Kiểm tra lại phiên bản dữ liệu trước khi lưu chỉnh sửa OCR. P02.1 thay thế điều kiện trùng người bằng kiểm tra bằng chứng phía máy chủ, vẫn giữ khóa giao dịch và phân tách tổ chức.

**Kiểm tra** AC04–AC05, thử liên kết trực tiếp và quay lại sau đổi vai trò bằng tài khoản thử khác. **Quay lui** phục hồi khung trước, giữ bộ phân giải địa chỉ tương thích. Không thay quyền API để xử lý lỗi menu.

### P03 · Đối chiếu một bộ hồ sơ từ đầu đến cuối phần đọc

**Phụ thuộc P01–P02.** Bắt đầu bằng S2 và S4. Đi từ `web/features/accountant/AccountantQueuePage.tsx` qua `AccountantWorkbenchView.tsx` tới `AccountantBundleDetailPage.tsx` và `shared/components/documents`. Bổ sung lý do và số tiền theo quyền trong `contracts/reconciliation.ts`, `api/reconciliation` nếu thiếu. Kiểm tra nguồn vị trí từ `agent/document_extractor.py` trước khi bật khoanh vùng.

**Mốc duyệt thiết kế đề xuất.** Trên laptop 1366 × 768, chọn sai lệch, kiểm tra hai nguồn, xem trường thiếu tọa độ, quay lại đúng dòng. Đối chiếu cùng tình huống trên điện thoại. Đánh giá khả năng đọc ở chế độ sáng và tối.

**Kiểm tra** AC06–AC08. **Quay lui** giữ đường mở tệp gốc và danh sách hiện tại nếu định vị chưa đáng tin. Không cần sửa lịch sử để cung cấp chế độ đọc.

### P04 · Smart Review và điều kiện trình duyệt

**Phụ thuộc P03.** Áp dụng Q30–Q33. Ánh xạ điều kiện chặn, dung sai từng loại và căn cứ ngoại lệ theo F04. Đồng bộ `contracts/reconciliation.ts`, `contracts/preferences.ts`, `agent/models.py`, `agent/document_extractor.py`, `agent/reconciliation_engine.py`, `api/reconciliation`, `api/preferences`, `web/features/settings`, `web/features/admin/AdminMasterDataPage.tsx` và `web/shared/components/reconciliation/OcrInlineEditorCard.tsx`.

1. Thử hai người cùng tổ chức có mức nhắc khác nhau, các điểm đúng ngưỡng, xác nhận đúng, sửa lặp, hoàn nguyên và một bộ nhiều tài liệu.
2. Tách chính sách tổ chức khỏi tùy chọn cá nhân. Giữ kết quả gốc từng phiên bản, tính lại theo trường, bảo toàn sự kiện và kiểm tra quyền tại máy chủ.
3. Trả về điều kiện còn thiếu, kết nối nút trình duyệt và cập nhật các bộ đếm. Đối chiếu dữ liệu cũ và cập nhật kỳ vọng S1, S6 cho cả hai mốc trước và sau khi kế toán trình. Kiểm tra kế toán không được quyết định; Admin được duyệt trực tiếp hoặc tự duyệt khi đủ điều kiện theo P02.1.

**Kiểm tra** AC09–AC12 và AC25. **Quay lui** dừng thao tác ghi có vấn đề, giữ đọc và lịch sử. Không khôi phục logic cũ nếu có thể bỏ sót điều kiện bắt buộc. Rủi ro cao do thay đổi cách tính tỷ lệ và trạng thái cũ.

### P05 · Quyết định, trả nội bộ và quản trị

**Phụ thuộc P04.** Áp dụng cùng ma trận Q32 khi Admin quyết định. Mở rộng yêu cầu nội bộ, quyết định và nhật ký qua `api/reconciliation`, `contracts/reconciliation.ts` và `web/features/admin`. Liên kết trả hồ sơ với hàng đợi kế toán. Chuyển danh mục, thành viên, chỉ số và kiểm toán sang thành phần dùng chung. Kiểm tra mọi nơi dùng trạng thái mới, kể cả xuất báo cáo và chế độ xem phía nhà cung cấp.

**Kiểm tra** AC13–AC15 và AC25. Theo Q31, thử với tổ chức có một kế toán và một Admin. Kiểm tra hai sự kiện riêng khi cùng Admin xác minh và duyệt, cùng trường hợp tự duyệt có kiểm soát. **Quay lui** tạm ngừng ghi quyết định mới, vẫn để người có quyền đọc việc đang chờ. Không biến việc trả nội bộ thành từ chối hoặc thông báo ra ngoài.

### P06 · Nộp chứng từ, nhà cung cấp và tệp giải trình

**Bản triển khai để đánh giá:** [đặc tả P06](22-p06-smart-upload.md), [checkpoint](21-p06-checkpoint.md), [ảnh so sánh](evidence/smart-upload/compare.html). Nhánh `feat/smart-upload`, draft PR vào develop; chưa merge hay deploy.

**Phụ thuộc P02 và P04–P05.** Theo Q34–Q36, cho nộp từng phần ở cả hai cách tạo giao dịch, tự động lưu nháp trong 7 ngày từ lần chỉnh sửa cuối, cảnh báo trước 48 giờ và kiểm tra lại khi bản xem trước hết hiệu lực sau 30 phút. Làm theo ba phần để kiểm chứng riêng.

1. **Xem trước, lưu nháp và xác nhận.** Đặt hợp đồng nhóm, mã lần gửi, quyền mở lại nháp, kiểm tra quan hệ và dọn tệp hết hạn trong `api/reconciliation`, `contracts/reconciliation.ts` và lưu trữ. Thử hai nhóm và một tệp không khớp trước khi nối giao diện. Kiểm tra trường hợp một nhóm đã nhận, một nhóm còn trong nháp và mất phản hồi.
2. **Hai cách tạo giao dịch.** Nối `web/features/vendor/VendorUploadPage.tsx` và `shared/components/reconciliation/InternalBundleUploadView.tsx` qua logic chung. Giữ quyền tự động cho nhà cung cấp và hai lựa chọn cho nội bộ. Theo dõi từng nhóm, xử lý gửi lại.
3. **Sau khi nộp.** Nối `VendorPortalView`, `VendorBundlesPage`, `VendorBundleDetailPage`, các trang giải trình và `BundleClarificationPanel`. Phân biệt bằng chứng với phiên bản nguồn. Bổ sung kiểm tra nguồn giữ lại, thay tệp và đối chiếu toàn bộ phiên mới ở API. Nối so sánh phiên bản vào `AccountantBundleDetailPage` và `AdminBundleDetailPage`. Kiểm tra quyền từng vai trò và xử lý hai lần nộp đồng thời.

**Kiểm tra** AC16–AC20 và AC25. **Quay lui** cho phép tra cứu kết quả đã nhận và tải bằng chứng theo quyền. Dừng tạo bản xem trước mới khi có lỗi. Đối soát dữ liệu trước dọn tệp, tránh tự gửi lại hoặc xóa nhóm đã thành công.

### P07 · Landing Page, xác thực, demo và hướng dẫn

**Phụ thuộc P01–P03, P05–P06 cho tiến độ.** Dùng `web/features/landing`, `auth`, `showcase`, `shared/components/site` và vùng Admin mới. Bảo toàn đăng nhập, đăng ký và cô lập đánh giá. Tận dụng dữ liệu tổ chức đã có, chỉ đề xuất thêm API nếu thiếu sự kiện cần thiết.

**Kiểm tra** AC21–AC22 và AC01–AC03 trên trang công khai. **Quay lui** phục hồi bố cục xác thực tương thích. Giữ phiên, tổ chức đã tạo và dữ liệu tiến độ, không tạo lại tài khoản.

### P08 · Công cụ làm việc hằng ngày

**Phụ thuộc P02–P06.** Bổ sung tìm nhanh, bộ lọc đã lưu, mật độ, thứ tự cột và phím tắt. Xem `web/shared/auth/privateDrafts.ts` để bảo toàn phạm vi phiên, `web/features/settings`, `contracts/preferences.ts` và `api/preferences` cho tùy chọn. Khả năng tìm kiếm mở rộng cần truy vấn theo quyền ở server nếu dữ liệu trên client không đầy đủ.

**Kiểm tra** AC23–AC24. **Quay lui** dùng mặc định khi cấu hình mới không đọc được, giữ nút điều hướng thông thường và tùy chọn cũ. Không xóa cấu hình hàng loạt.

### P09 · Nghiệm thu tích hợp

**Phụ thuộc kết quả P01–P08.** Đối chiếu [ma trận nghiệm thu](08-acceptance-criteria.md) với `tests/e2e`, kiểm thử web, API, Python và bộ dữ liệu cô lập. Mở rộng cấu hình thử sáng tối và chuyển động. Ghi bằng chứng theo ca, thiết bị và phiên bản. Đánh giá thủ công kết quả hiển thị sau khi các kiểm tra tự động đạt.

**Kiểm tra** AC01–AC26 và S1–S6. **Khi lỗi** xác định giai đoạn phát sinh, giới hạn tính năng lỗi và kiểm tra lại luồng liên quan. Không coi ca bị bỏ qua là đã đạt. Hoàn thành nghiệm thu chưa cho phép phát hành.

## Trước khi chuyển sang thực hiện

Mỗi phạm vi dự kiến thực hiện cần nêu thao tác, tệp bị ảnh hưởng, phụ thuộc mới, dữ liệu và cách khôi phục nếu có. Thay đổi schema chỉ áp dụng sau khi được phép, có bản sao phục hồi đã kiểm chứng và đánh giá dữ liệu cũ. Không gộp thay đổi production vào phê duyệt tài liệu.
## P02.1 · Kết quả và lộ trình tiếp theo

Đã triển khai bảng ba vai trò, tab Quản trị trước Phê duyệt, nhớ không gian, danh sách Admin hợp nhất, tra cứu PO/GRN, trình và quyết định có xác nhận. API kiểm tra bằng chứng trong giao dịch khóa hàng, cho phép tự duyệt và duyệt trực tiếp, giữ phân tách tổ chức. Xem [quyết định và phạm vi](10-p02.1-admin-workspace.md). P03–P08 tiếp tục theo bảng phân bổ trong tài liệu này. Dừng sau P02.1 để người dùng đánh giá.
## P02.2 · Toolbar thích ứng

Đã triển khai toolbar dùng chung ba vai trò, badge theo từ khóa, API phân loại và KPI cùng nguồn. Phần xác minh rủi ro, trả lại xử lý hoặc phân công vẫn theo P04–P08 khi có dữ liệu tương ứng. [Checkpoint](11-p02.2-checkpoint.md) chứa cách tiếp tục và kết quả đã kiểm chứng. Sau [bàn giao P02.2](12-p02.2-adaptive-toolbar.md), dừng để người dùng đánh giá.


## P03 · Bản triển khai để đánh giá

P02.2 đã được người dùng duyệt. P03 triển khai theo phương án A. Xem [phạm vi, lựa chọn kỹ thuật và giới hạn](14-p03-hybrid-workspace.md) cùng [checkpoint và kết quả kiểm thử](13-p03-checkpoint.md). Dừng sau P03 để người dùng đánh giá trước P04.


## P04 · Smart Review đã triển khai để đánh giá

Người dùng đã duyệt toàn bộ P04. [Đặc tả triển khai và kiểm chứng](18-p04-smart-review.md), [checkpoint tiếp tục](17-p04-checkpoint.md) và [ảnh so sánh](evidence/smart-review/compare.html) là cập nhật hiện hành tiếp nối P03. Admin giữ toàn quyền nội bộ, kể cả tự duyệt/direct approval khi đủ điều kiện. Tách khuyến nghị máy khỏi lần trình của con người. Nhánh `feat/smart-review`, draft PR vào develop; không merge hoặc deploy trong đợt này.


## P05 · Bản triển khai để đánh giá

P04 đã được duyệt trên staging và phát hành production qua PR #23, merge `c8e0c58`. P05 được duyệt toàn bộ A trên `feat/contextual-decision`. Xem [đặc tả và lựa chọn kỹ thuật](20-p05-contextual-decision.md), [checkpoint](19-p05-checkpoint.md), [ảnh so sánh](evidence/contextual-decision/compare.html). Admin giữ toàn quyền nội bộ, kể cả tự duyệt và duyệt trực tiếp khi đủ điều kiện. AC14 đã chỉnh tương ứng. Bàn giao draft PR vào develop, chưa merge hoặc deploy P05.

## P07 · Cập nhật triển khai Verune

P06 đã phát hành qua PR28. Người dùng duyệt logo chữ B và toàn bộ C2–C6 trên `feat/verune-onboarding`: nhận diện Verune/by Pyneath, Landing, đăng ký hai bước, onboarding theo dữ liệu tổ chức và demo cô lập. Migration0005 thêm một bảng, không đổi receipt/nguồn P06. Xem [đặc tả24](24-p07-verune-onboarding.md), [checkpoint23](23-p07-checkpoint.md), [ảnh](evidence/verune-onboarding/compare.html). Bàn giao draft PR develop; chưa merge/deploy.
