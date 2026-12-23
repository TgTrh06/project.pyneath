# P07 · Verune — Giới thiệu sản phẩm và bắt đầu sử dụng

## Phê duyệt và baseline

Người dùng duyệt kế hoạch P07, nhánh `feat/verune-onboarding`, tiếp nối develop `0a64626197b1f88192c43a51bfe1b68d08de541a`. P06 đã phát hành qua PR #28 bằng Merge commit `0d690308be882fc4c722fa8b11ff98174cde7355`; CI main/CD production thành công, smoke 14/14. Hai commit có cùng tree `15bff997441718307e963e6da9299f355376b399`.

Người dùng đã chọn B và duyệt tiếp tục toàn bộ C2–C6: tích hợp frontend/backend/contracts, migration, checkpoint, kiểm thử, ảnh so sánh và draft PR develop. Giới hạn dừng C1 trước đó đã được thay thế bằng phê duyệt này. **Chưa được merge hoặc deploy P07.**

## Quyết định nhận diện

- Tên sản phẩm: **Verune**.
- Dòng mô tả: **Invoice & Document Reconciliation**.
- Chữ ký thương hiệu: **by Pyneath**.
- Tagline: **Verune brings every document into agreement.**
- **Điều chỉnh C1 được duyệt:** chính chữ Verune là logo, serif đương đại, tinh chỉnh tỷ lệ/khoảng cách toàn bộ từ và tạo điểm riêng ở V cùng r/e (lựa chọn 1A/2A/3A). Giữ Forest & Ink, Forest Graphite, Refined Hybrid và hệ component hiện hành.
- Hero/xác thực có thể dùng wordmark, mô tả và chữ ký đầy đủ. Sidebar/header dùng wordmark đứng riêng, không thêm biểu tượng bên cạnh. Favicon/sidebar thu gọn dùng chữ V trích nguyên đường nét từ cùng wordmark. Footer giữ chữ ký. Tagline dùng trong phần giới thiệu; nội dung nghiệp vụ tiếp tục bằng tiếng Việt.
- Đổi toàn bộ bề mặt sản phẩm và tài liệu hiện hành: landing/auth/demo, header/footer/sidebar/menu, loading, title, metadata, favicon và ảnh chia sẻ. Không đổi tên dữ liệu do người dùng tạo.
- Giữ repo, `@pyneath/*`, API, cookie, khóa lưu tùy chọn, domain và tài nguyên Railway/Vercel. Giữ migration, commit, log và bằng chứng lịch sử. Không thay thế hàng loạt chuỗi Pyneath trong dữ liệu/kho mã.

### C1 · Đã chọn B · Vững vàng

[Bảng duyệt logo chữ responsive](evidence/verune-wordmark/review.html) · [So sánh A/B/C](evidence/verune-wordmark/shortlist.png) · [Ảnh tổng quan](evidence/verune-wordmark/review-desktop.png).

| Phương án | Ý tưởng | Cân nhắc |
|---|---|---|
| A · Thanh lịch | Chân serif nối mềm, tương phản vừa, V mở rộng, đầu vai r tròn. | Đề xuất ban đầu, không được chọn. |
| **B · Vững vàng — được chọn** | Nét chắc hơn, chân nêm và vai r sắc, nhịp chữ gọn. | Người dùng liên hệ với hình tượng pine của Pyneath. Giữ khoảng thở cho chữ ký. |
| C · Cởi mở | Chân loe nhẹ, vai mềm, lòng chữ thoáng và nhịp rộng hơn. | Nhẹ hơn B; favicon cần nền tương phản và khoảng trống phù hợp. |

Cùng kích thước khung và nền khi so sánh; có bản một màu/đảo màu, header/sidebar, tagline và V ở 16/24/32/48 px. Sáu chữ của mỗi wordmark là path vector tự vẽ, không phải chuỗi chữ đặt bằng Georgia hoặc font ngoài. V dùng chung đường nét chính xác với wordmark tương ứng; chỉ đổi khung/kích thước khi đặt favicon. Be Vietnam Pro hiện có chỉ dùng cho chú thích của board. B đã được chọn làm hướng logo chính; cân chỉnh quang học/tài nguyên tích hợp ở bước tiếp theo khi được yêu cầu. Không tự thêm hình cây thông hoặc đổi đường nét B từ lý do lựa chọn.

Người dùng đã duyệt dựng lại C1 theo hướng logo chữ và dừng để chọn. [Bộ biểu tượng vòng 1](evidence/verune-identity/review.html) giữ làm lịch sử khám phá, không còn là bộ đề xuất hiện hành. Quyết định này thay cho phần biểu tượng riêng trong kế hoạch ban đầu.

## Landing · Premium Product Experience

Thứ tự nội dung: hero và minh họa sản phẩm → tình huống sai lệch → quy trình tương tác → giá trị ba vai trò → kiểm soát/truy vết → FAQ/CTA/footer. CTA chính “Đăng ký doanh nghiệp”, phụ “Tìm hiểu quy trình”; phiên đã đăng nhập có lối vào không gian làm việc.

Minh họa dùng sản phẩm P06 và dữ liệu mẫu không riêng tư. Màu đi cùng nhãn/biểu tượng; giảm chuyển động vẫn đọc đủ quy trình. Nội dung phản ánh ngưỡng doanh nghiệp, Smart Review, Hybrid Workspace, Smart Upload và quyền Admin được tự duyệt/duyệt trực tiếp khi đủ điều kiện. Rà soát mô tả cũ về 50/50, OCR cố định 85% và quy định bốn mắt. Không thêm tuyên bố hiệu quả/khách hàng/chứng nhận chưa kiểm chứng.

## Xác thực và đăng ký hai bước

Desktop có vùng thương hiệu và form; mobile ưu tiên form.

1. Doanh nghiệp: tên và mã số thuế; kiểm tra định dạng trước khi tiếp tục.
2. Admin: họ tên, email, mật khẩu và xác nhận. Quay lại giữ dữ liệu trong phiên form, không lưu mật khẩu vào localStorage/sessionStorage.
3. Thành công: vào tổ chức thật, hiển thị checklist. Lỗi cạnh trường, focus trường sai đầu tiên; không xóa dữ liệu hợp lệ khi API lỗi.

Tái sử dụng transaction tạo tổ chức/Admin và bảo vệ email trùng. Bổ sung kiểm thử gửi đồng thời và phản hồi bị mất. Khi kết quả chưa rõ, kiểm tra phiên hoặc hướng dẫn đăng nhập; không tự báo thành công hoặc tạo lại tổ chức. Không bổ sung SSO, xác minh email, quên mật khẩu hoặc hệ thống lời mời trong P07.

## Progressive Onboarding

Checklist ở không gian Quản trị, không chặn tác vụ hay quyền. Các mục tạo tổ chức, thêm kế toán, thêm nhà cung cấp, xem chính sách và tiếp nhận bộ đầu tiên dẫn đến đúng màn hình/tác vụ hiện có.

| Mục | Cơ sở hoàn tất |
|---|---|
| Tạo tổ chức | Có tổ chức thật sau đăng ký. |
| Thêm kế toán | Có tài khoản kế toán đang hoạt động trong tổ chức. |
| Thêm nhà cung cấp | Có nhà cung cấp của tổ chức. |
| Xem chính sách | Admin chủ động xác nhận đã xem chính sách hiện hành. Có mặc định không được tính là đã xem. |
| Hồ sơ đầu tiên | Có hồ sơ tiếp nhận thành công; nháp tải tệp chưa được tính. |

Admin vẫn làm việc được khi chưa thêm kế toán. “Để sau” thu gọn và có cách mở lại. Tiến độ đọc lại từ máy chủ sau reload/đổi thiết bị. Xác nhận xem chính sách gắn nội dung/phiên chính sách; thay đổi chính sách yêu cầu xem lại. Lỗi tải hiện thử lại, không giả định mọi mục chưa hoàn tất.

Tổ chức đánh giá được nhận diện riêng, không hoàn thành tiến độ tổ chức thật. Các sự kiện dữ liệu đọc theo quyền tổ chức, không tin cờ client gửi để đánh dấu hoàn tất.

## Demo

Giữ tuyến riêng và S1–S6, tải bộ mẫu, diễn giải ngắn từng ca, trạng thái tạo tổ chức đánh giá và hướng dẫn ba vai trò. Không tự thay phiên thật bằng tài khoản demo. Sang đăng ký thật không sao chép tài liệu, thành viên hoặc tiến độ mẫu. Demo liên kết ở footer phù hợp, không cạnh tranh với CTA đăng ký ở mọi vị trí.

## Phạm vi kỹ thuật sau khi C1 được duyệt

| Khu vực | Phạm vi |
|---|---|
| Web | `features/landing`, `auth`, `showcase`, `admin`; thành phần brand/site; app sidebar/menu/title; `index.html`, tài nguyên `public`. |
| API/contracts | Đọc tiến độ theo tổ chức, xác nhận xem chính sách, lưu lựa chọn thu gọn theo Admin. Tái sử dụng cổng thành viên, vendor, policy và hồ sơ. |
| Lưu trữ | Dự kiến migration bổ sung nhỏ lưu xác nhận chính sách theo tổ chức/người xác nhận và lựa chọn onboarding theo Admin. Không lưu cờ riêng cho việc có thể suy ra từ dữ liệu thật. |
| Agent | Không dự kiến thay pipeline/contract. |
| Tài liệu | README, hướng dẫn hiện hành, Master Plan, roadmap, AC21–AC22, checkpoint, đặc tả và ảnh so sánh. |

Không backfill đã xem cho doanh nghiệp cũ, không đổi dữ liệu nháp/receipt/lịch sử P06, không thêm dependency mặc định. Nếu cần thay đổi vượt phạm vi, trình điều chỉnh trước khi thực hiện. Giữ riêng các tệp `docs/bao-cao` người dùng đang sửa.

## Các mốc và kiểm chứng

| Mốc | Kết quả | Điều kiện |
|---|---|---|
| C0 | Baseline, nhánh, kiểm kê, ảnh trước thay đổi, checkpoint. | Đối chiếu develop/main, giữ tệp người dùng. |
| C1 | Ba hướng logo chữ serif và ứng dụng; V trích từ wordmark cho favicon. | Dừng xin duyệt một hướng; chưa tích hợp. |
| C2 | Landing/nhận diện nhất quán. | Responsive, sáng/tối, liên kết, nội dung đúng P06. |
| C3 | Auth hai bước. | HTTP/PG và browser: lỗi, gửi trùng, quay lại, phiên. |
| C4 | Checklist/API/dữ liệu. | Quyền, dữ liệu thật, xem lại policy, để sau, xuyên phiên. |
| C5 | Demo Verune. | S1–S6, tải tệp, cô lập tổ chức/tiến độ/phiên. |
| C6 | Kiểm thử, ảnh, Master Plan và draft PR develop. | Dừng đánh giá; không merge/deploy. |

Nghiệm thu AC21–AC22, nhận diện mọi bề mặt, tương thích phiên/theme/sidebar/liên kết cũ, hồi quy quyền Admin/P04–P06; HTTP/PostgreSQL thật; migration/restore trên bản sao. Kiểm tra bàn phím/focus, reduced motion, Axe, hai chủ đề và 360/390/768/1366/1920 px. Không xem ca bỏ qua là đạt; checkpoint ghi ca, giới hạn và bước tiếp theo. C0/C1 chỉ kiểm tra tài liệu, board và tài nguyên, không báo đã kiểm chứng onboarding chưa triển khai.

[Checkpoint P07](23-p07-checkpoint.md).

## Thiết kế triển khai hiện hành C2–C6

- Nhận diện: `VeruneWordmark` và `VeruneInitial` dùng đúng outline B; favicon/metadata/share image và bề mặt công khai/nội bộ thống nhất. Dùng font hệ thống Cambria/Times New Roman/Liberation Serif cho tiêu đề P07 tiếng Việt để tránh Georgia ghép glyph dấu không đều trên Windows; không thêm font.
- Đăng ký hai bước dùng schema contracts chung, dữ liệu form chỉ trong bộ nhớ, lỗi cạnh trường, khóa gửi đồng thời bằng ref và giữ giá trị khi quay lại. Mất phản hồi sau commit đọc lại phiên; chỉ phục hồi khi email và doanh nghiệp khớp, không lặp POST tạo tổ chức.
- API `GET/PATCH /api/v1/admin/onboarding`, `POST /api/v1/admin/onboarding/policy-review` chỉ Admin. Tenant/user lấy từ principal, không nhận ID phạm vi từ client; schema request strict.
- Migration `0005_onboarding.sql` thêm `onboarding_state`, khóa chính organization/user, FK cascade. `collapsed` theo người dùng; xác nhận chính sách chia sẻ giữa Admin cùng tổ chức theo revision chính sách hiện hành. PATCH thu gọn không ghi đè xác nhận và ngược lại. Không backfill.
- Revision chính sách tạo bằng SHA-256 của snapshot trường rõ thứ tự, id và updatedAt. Đổi chính sách làm xác nhận cũ không còn hợp lệ; POST revision cũ trả409.
- Kế toán cần trạng thái active; có vendor và bundle đã tiếp nhận từ dữ liệu tổ chức. Hồ sơ uploaded/processing và nháp không được tính. Không lưu cờ hoàn tất tự do cho bốn mục dữ liệu.
- `isEvaluation` là metadata tùy chọn tương thích ngược trong account/session, do repository tổ chức cung cấp. Banner đánh giá hiện theo metadata, không suy ra từ tên doanh nghiệp. Không đánh dấu tiến độ thật trong tổ chức đánh giá. Tạo demo không đổi session, không sao chép mẫu vào tổ chức thật.
- Checklist ở vùng Admin Quản trị (metrics/users/master-data/audit), có thử lại khi tải lỗi, xem tóm tắt chính sách trước khi xác nhận. Luồng phê duyệt và quyền Admin P02.1/P04–P06 giữ nguyên.

## Bằng chứng triển khai

[So sánh P06/Verune](evidence/verune-onboarding/compare.html) chứa 16 cặp public cùng trang/chiều rộng/chủ đề, ảnh bước2/lỗi đăng ký, checklist, thu gọn và hộp xem chính sách. Ảnh trước là public P06 production đã chụp chỉ đọc ở C0; ảnh sau là stack local và tổ chức thử cô lập. Xem checkpoint23 và checks PR cho kết quả hiện hành; không coi ảnh là thay thế kiểm thử nghiệp vụ.
