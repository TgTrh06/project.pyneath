# P07 · Checkpoint Verune

## Hiện hành · Tích hợp VERUNE B Đằm chắc — bàn giao draft PR develop

Người dùng đã duyệt bản vector và cho phép tích hợp logo/favicon vào sản phẩm, kiểm thử, cập nhật checkpoint, ảnh so sánh và mở draft PR develop. **Chưa được merge hoặc deploy.** Nhánh `feat/verune-wordmark`, baseline develop `5674d8153f60f4e1f2c72a4aa0de511ac423bc75`; giữ nguyên các tệp báo cáo người dùng trong `docs/bao-cao`.

- Component dùng chung lấy đường nét từ B Đằm chắc đã duyệt, hai E dùng một master và V thu gọn cùng path V đầu wordmark. Header/footer, auth và sidebar có wordmark nhỏ nhất 128 px; panel auth lớn giữ kích thước 224 px.
- Đồng bộ SVG công khai, favicon SVG/ICO/PNG32, Apple icon180 và ảnh social1200×630. `index.html` có khai báo SVG/fallback/Apple; bản build đã đối chiếu đủ 8 tài nguyên công khai với nguồn hiện hành. Tên trong câu văn, accessible labels và metadata vẫn viết Verune.
- Kiểm chứng local: Web unit81/81 + boundary2/2; Web lint/build đạt; Playwright landing/navigation15/15; 18 lượt Axe bổ sung zero violations. Đối chiếu runtime/social/public với vector đã duyệt; không cắt glyph, đúng VERUNE, wordmark nhỏ ≥128 px.
- [58 ảnh — 29 cặp trước/sau](evidence/verune-wordmark-integration/compare.html), cùng code baseline, chủ đề, kích thước và API fixture tổng hợp; đây là kiểm chứng giao diện, không phải smoke backend hoặc deployment mới. Gồm public/auth/demo, ba vai trò, sidebar gọn, menu mobile và social.
- Không đổi backend/contracts/Agent, database, dependency, khóa phiên hoặc hạ tầng. Lượt CI feature/PR sẽ kiểm tra lại toàn bộ gates, CD phải skip theo chính sách feature branch. Kết quả CI/PR cuối được ghi trong mô tả PR và handoff để không tạo vòng commit tài liệu kích hoạt lại CI.

[Bàn giao tích hợp](25-p07-wordmark-integration.md), [bằng chứng máy đọc](evidence/verune-wordmark-integration/validation.json). Checkpoint tiếp tục: `.openai/verune-wordmark/handoff.json`. Dừng với draft PR vào develop để người dùng đánh giá; không chuyển ready, merge hoặc deploy khi chưa được duyệt.

## Lịch sử · B Đằm chắc · Chuẩn hóa vector và favicon trước tích hợp

**Đã chọn B · Đằm chắc.** Người dùng duyệt chuẩn hóa logo vector VERUNE và favicon lấy từ chữ V, cập nhật checkpoint rồi dừng để duyệt. Phạm vi chỉ tài nguyên nhận diện và tài liệu; không tích hợp, commit/push hoặc deploy.

- [Trang duyệt vector](evidence/verune-uppercase-b-vector/review.html), [ảnh logo](evidence/verune-uppercase-b-vector/logo-preview.png), [favicon kích thước thực](evidence/verune-uppercase-b-vector/favicon-proof.png), [hướng dẫn tài nguyên](evidence/verune-uppercase-b-vector/README.md).
- 4 wordmark SVG (currentColor/Ink/Forest/đảo màu), V độc lập, 3 favicon SVG, 24 favicon PNG (16–512 px), ICO 16/32/48 và 3 wordmark PNG 1280 px. Tất cả nằm trong thư mục evidence, không nằm trong tài nguyên ứng dụng.
- Nét Bézier số hóa từ B đã chọn; chuẩn hóa cap/baseline và hai E về cùng master. V độc lập và ba favicon dùng **chính xác cùng path V** đầu wordmark. Có nguồn JSON và vùng raster tham chiếu để đối chiếu.
- Kiểm chứng: 8 SVG không phụ thuộc font/ảnh/script; đúng thứ tự VERUNE, cùng E master, đường nét trong viewBox. 24 PNG đúng kích thước, giải mã 3 frame ICO; 15 lượt V ở 16/24/32/48/64 px trên 3 nền đều liền và không chạm mép. Board 360/390/768/1440 px không tràn ngang, không lỗi tài nguyên/JavaScript; xem trực tiếp desktop, favicon và mobile.
- Báo cáo `.openai/p07/c1-uppercase-vector-validation.json`; handoff `.openai/p07/handoff.json`. Không chạy lại API/Agent vì không đổi sản phẩm. Không cài dependency.

**Bước kế tiếp:** người dùng duyệt bản vector/favicon hoặc yêu cầu chỉnh nét. Chưa được tự tích hợp dù hướng B đã được chọn. Logo Verune B cũ trên staging và production giữ nguyên.

## Lịch sử · Vòng 3 · Ba mẫu VERUNE serif mềm

P07 đã được duyệt merge vào develop qua [PR29](https://github.com/TgTrh06/project.pyneath/pull/29), squash commit `5674d8153f60f4e1f2c72a4aa0de511ac423bc75`. [CI develop](https://github.com/TgTrh06/project.pyneath/actions/runs/51310681439) và [CD staging](https://github.com/TgTrh06/project.pyneath/actions/runs/51312083609) thành công; smoke P07 bổ sung 12/12. Logo B dạng Verune vẫn đang chạy trên staging. Main/production giữ nguyên P06; các giới hạn chưa merge/deploy trong phần C0–C6 bên dưới là lịch sử trước lần duyệt PR29.

**Phê duyệt mới:** `1A, 2A, 3A, 4A`; dựng ba mẫu logo chữ **VERUNE** viết hoa, serif mềm và phát triển từ B · Vững vàng. Trong câu văn vẫn dùng **Verune**, giữ descriptor, by Pyneath, tagline và Forest & Ink. Chỉ dựng mẫu, cập nhật checkpoint rồi **dừng để người dùng chọn**. Không tích hợp, commit/push hoặc deploy.

- [Board xem/phóng to](evidence/verune-uppercase-soft-serif/review.html), [ảnh gốc](evidence/verune-uppercase-soft-serif/exploration-board.png), [phạm vi và hướng tiếp tục](evidence/verune-uppercase-soft-serif/README.md), [prompt](evidence/verune-uppercase-soft-serif/prompt.txt).
- **A · Thanh thoát:** nhẹ, serif nối cong và nhịp thanh lịch. **B · Đằm chắc:** tiếp nối B rõ nhất, nét chắc và chân chữ mềm; đề xuất để tinh chỉnh tiếp. **C · Cởi mở:** dáng rộng, đầu nét tròn hơn và cảm giác thân thiện.
- Board do imagegen dựng từ mẫu B cũ; gồm nền sáng/tối, sidebar mở/thu gọn, header landing và minh họa V cho favicon. Đây là **raster khám phá**, không phải SVG outline/font mới hoặc favicon runtime. Nhãn kích thước favicon trên board chỉ minh họa; chưa phải kiểm chứng pixel thực. Vòng vector sau lựa chọn sẽ chốt đường nét, khoảng cách VE/RU/NE và V nhỏ.
- Không sửa nguồn ứng dụng, contracts, Agent, tài nguyên public, dependencies hoặc database. Không đổi nhận diện trên staging. Bộ vector B và board C1 trước được giữ nguyên làm nguồn đối chiếu.
- Kiểm chứng board: ảnh gốc 1536×1024; Chromium tại 360/390/768/1440 px không tràn trang, không lỗi JavaScript/tài nguyên; font chú thích local tải đủ. Phóng 200% chỉ cuộn trong vùng ảnh và trở về vừa khung được. Lưu ba ảnh desktop/mobile/mobile-zoom; không chạy lại API/Agent vì không thay hành vi sản phẩm.

**Checkpoint tiếp tục:** `.openai/p07/c1-uppercase-validation.json` và `.openai/p07/handoff.json`. Chờ người dùng chọn A/B/C hoặc chỉ rõ chi tiết muốn phối hợp. Chưa có mẫu uppercase được chọn; lựa chọn một mẫu cũng chưa cấp quyền tích hợp/deploy.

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
