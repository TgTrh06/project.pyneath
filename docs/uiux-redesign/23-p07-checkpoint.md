# P07 · Checkpoint Verune

## Phê duyệt và điểm dừng

Người dùng duyệt P07 theo [đặc tả 24](24-p07-verune-onboarding.md), **dừng ở C1 để duyệt nhận diện**. Chỉ sau lựa chọn nhận diện mới tiếp tục tích hợp C2–C6. Chưa được merge/deploy P07. **Phê duyệt tiếp theo: triển khai C2–C6 với wordmark B, sửa frontend/backend/contracts và migration, kiểm thử, ảnh so sánh và draft PR develop.** Không thay đổi cloud hoặc deploy.

**Điều chỉnh hiện hành:** người dùng yêu cầu chính Verune làm logo chữ; chốt 1A/2A/3A (serif đương đại, tinh chỉnh cả từ với nét riêng ở V và r/e, V trích từ wordmark cho favicon). Đã duyệt dựng lại ba phương án và dừng để chọn. Vòng biểu tượng cũ chỉ giữ lịch sử. **Người dùng đã chọn B · Vững vàng**, nêu liên hệ với hình tượng pine của Pyneath. Đây là lựa chọn hướng B hiện có, không phải yêu cầu bổ sung biểu tượng cây thông.

Nhánh `feat/verune-onboarding`, baseline develop `0a64626197b1f88192c43a51bfe1b68d08de541a`. P06 production `0d690308be882fc4c722fa8b11ff98174cde7355` qua PR #28; cùng tree `15bff997441718307e963e6da9299f355376b399`. Fetch remote develop/main đã hoàn tất; không đồng bộ merge lịch sử hoặc push nhánh trong C0–C1.

## Trạng thái

| Mốc | Trạng thái |
|---|---|
| C0 | Đã tạo nhánh và lưu phạm vi phê duyệt; baseline logo cũ, 16 ảnh public P06: home/login/register/demo × 1366/390 × sáng/tối trong `.openai/p07/baseline`. Chỉ đọc production công khai, không tạo tổ chức/đăng nhập. |
| C1 | Vòng 2 logo chữ: ba wordmark vector và ba SVG chữ V tương ứng, board HTML, 6 ảnh board/chi tiết và 12 ảnh favicon kích thước thật. **Đã chọn B · Vững vàng**; đã tích hợp đúng outline B vào C2. |
| C2 | Nhận diện B trên bề mặt công khai/nội bộ, favicon và metadata; Landing tương tác và nội dung đúng P06. Font tiêu đề Việt được kiểm tra thực tế. |
| C3 | Đăng ký hai bước, lỗi cạnh trường, giữ giá trị khi quay lại; HTTP concurrency và browser mất phản hồi đạt, không lặp POST tạo tổ chức. |
| C4 | API/checklist dữ liệu thật, một bảng onboarding_state; chỉ Admin, revision chính sách, cô lập tổ chức và để sau riêng từng người đã kiểm chứng. |
| C5 | Metadata phiên và banner đánh giá, S1–S6/tải mẫu giữ nguyên; demo không thay phiên hoặc hoàn thành tiến độ thật. |
| C6 | Local: API97/97 PG17 và PG18, Web81+2, Agent30, tooling38, Chromium/Axe40/40; 58 ảnh. Chuẩn bị commit/draft PR develop và theo dõi CI. |

## Nhận diện được chọn và bộ so sánh

- [Board logo chữ responsive](evidence/verune-wordmark/review.html).
- [Tổng quan](evidence/verune-wordmark/review-desktop.png), [mobile](evidence/verune-wordmark/review-mobile.png).
- [So sánh ngắn A/B/C](evidence/verune-wordmark/shortlist.png).
- A · Thanh lịch: [ảnh](evidence/verune-wordmark/concept-a.png), [wordmark SVG](evidence/verune-wordmark/verune-a-wordmark.svg), [V SVG](evidence/verune-wordmark/verune-a-v.svg). Đề xuất ban đầu của trợ lý; người dùng đã chọn B.
- **B · Vững vàng — đã được người dùng chọn:** [ảnh](evidence/verune-wordmark/concept-b.png), [wordmark SVG](evidence/verune-wordmark/verune-b-wordmark.svg), [V SVG](evidence/verune-wordmark/verune-b-v.svg).
- C · Cởi mở: [ảnh](evidence/verune-wordmark/concept-c.png), [wordmark SVG](evidence/verune-wordmark/verune-c-wordmark.svg), [V SVG](evidence/verune-wordmark/verune-c-v.svg).
- [Nguồn đường nét và tham số](evidence/verune-wordmark/lettering-source.json), [hướng dẫn tài nguyên](evidence/verune-wordmark/README.md).

Board minh họa nền giấy, Forest Graphite, sidebar mở rộng/thu gọn, header nhỏ, chữ V 16/24/32/48 px, wordmark một màu và tagline. Logo vẽ bằng path vector, không dùng SVG text hoặc font ngoài; Be Vietnam Pro hiện có chỉ dùng cho chú thích. Logo B đã tích hợp trong C2; board là lịch sử lựa chọn. [Bộ biểu tượng vòng 1](evidence/verune-identity/review.html) được giữ làm lịch sử khám phá.

## Kiểm chứng C0–C1

Chromium đã render board vòng 2 tại 360/390/768/1440 px không tràn ngang, không page errors hoặc tài nguyên lỗi. Font chú thích local tải thành công. Kiểm tra SVG không chứa text/font/image/href; path V khớp chính xác ở từng cặp wordmark/favicon. Đã xem ảnh desktop và mobile, các chữ giữ nhịp riêng sau cân khoảng cách r–u–n. Chỉ kiểm chứng khả năng hiển thị đề xuất, chưa kiểm thử tích hợp toàn ứng dụng.

Log/handoff vòng 2: `.openai/p07/c1-wordmark-validation.json`, `capture-wordmark-review.log`, `build-wordmark-review.cjs`, `capture-wordmark-review.cjs`, `handoff.json`. SVG/JSON/HTML là nguồn chỉnh sửa được; PNG là bản xem. Log vòng 1 vẫn giữ trong `.openai/p07/c1-validation.json`. Không chạy lại bộ API/Agent vì chưa thay hành vi ứng dụng. Không cài dependency, chạy migration, mở PR hoặc deploy.

## Tiếp tục khi bị ngắt

1. Đọc checkpoint, đặc tả 24, lựa chọn mới nhất của người dùng và `git status`.
2. B · Vững vàng đã được chọn. Giữ lựa chọn B, không hỏi lại A/B/C. Người dùng đã duyệt tiếp tục C2–C6.
3. Sau khi duyệt, ghi nhận wordmark được chọn, tinh chỉnh tỷ lệ/favicon và triển khai trong phạm vi đã duyệt. Không coi gợi ý A là phê duyệt; không quay lại tích hợp biểu tượng vòng 1.
4. Giữ `docs/bao-cao` và ảnh của người dùng ngoài thay đổi/stage. Không force-push, không merge main/develop, không deploy nếu chưa được duyệt riêng.
5. Giữ repo/package/cookie/storage key/domain/cloud định danh cũ; chỉ đổi thương hiệu sản phẩm và tài liệu hiện hành. Ghi bằng chứng lịch sử P06 đúng mốc phát hành, không sửa lịch sử thành Verune.

## Kiểm chứng cuối C2–C6

| Hạng mục | Kết quả |
|---|---|
| API HTTP/PostgreSQL17 | 97/97, không skip. |
| API HTTP/PostgreSQL18 | 97/97, không skip. |
| Web unit/boundary | 81 +2. |
| Agent OCR/LangGraph | 30/30. Không thay pipeline/contract Agent. |
| Tooling | 38/38. |
| Lint/build | Toàn workspace đạt; giữ cảnh báo chunk PDF/Zod. |
| Audit | Gate đạt theo allowlist hiện có, unknown=[]; không báo tất cả advisory bằng0. Không thêm dependency/đổi lockfile. |
| Chromium/Axe stack thật | 40/40; log full-browser-verified.log. Gồm P04–P06 và hai luồng P07. |
| QA sáng/tối | 16 lượt Axe tại390px, zero violations: public/form và onboarding/policy trên tổ chức local thật. Auth public được mock chỉ cho QA theme, không dùng làm bằng chứng nghiệp vụ. |
| Migration/restore | 24 bảng cũ giữ nguyên schema/index/counts/digests, thêm1 bảng; dumpPG17→restorePG18 đủ25 bảng và đọc lại bundle. |
| Schema drift | drizzle-kit generate báo không có thay đổi; không sinh probe migration. |
| Ảnh | 58 PNG:16 cặp public P06/Verune và26 ảnh bổ sung. Không page errors/overflow trên các màn hình đã chụp. |

[So sánh trước/sau](evidence/verune-onboarding/compare.html). Trước: public P06 production chụp chỉ đọc ở C0. Sau: stack local, tổ chức synthetic. Đã xem trực tiếp Landing desktop, form mobile dark và checklist/policy. Tiêu đề dùng font hệ thống hỗ trợ Việt, logo vector không đổi.

Đã phát hiện và sửa anchor home/lp-title bị mất khi thay bố cục. Các ca identity mới cùng suite serial với nghiệp vụ, chờ cửa sổ xác thực trước luồng đăng ký để không chạm hạn20/phút của cùng IP; không tăng hạn hoặc bỏ kiểm tra CSRF/console. Ca reload checklist chờ phản hồi lưu thành công trước reload.

Log hiện hành: `.openai/p07/api-pg17-final.log`, `api-pg18.log`, `web-unit-final.log`, `agent-tests.log`, `tooling.log`, `audit.log`, `lint-final.log`, `build-final.log`, `full-browser-verified.log`, `theme-a11y-report.json`, `visual-report.json`, `migration-restore-report.json`, `handoff.json`. CI/PR cập nhật trong mô tả PR và handoff sau push, tránh commit lặp chỉ để ghi trạng thái từng run.
