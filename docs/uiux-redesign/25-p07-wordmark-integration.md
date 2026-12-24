# P07 · Tích hợp VERUNE B · Đằm chắc

## Phạm vi được duyệt

Người dùng chọn B · Đằm chắc từ ba wordmark serif mềm, duyệt chuẩn hóa vector/favicon, sau đó duyệt tích hợp vào sản phẩm, kiểm thử, checkpoint, ảnh so sánh và draft PR develop. **Chưa merge hoặc deploy.** Nhánh `feat/verune-wordmark` từ develop `5674d8153f60f4e1f2c72a4aa0de511ac423bc75` (PR29, P07 staging đã đạt CI/CD và smoke12/12). Main/production vẫn P06 `0d690308be882fc4c722fa8b11ff98174cde7355`.

## Thay đổi

- `shared/components/brand/lettering.ts` lưu master V/E/R/U/N và vị trí sáu chữ. `BrandMark.tsx` dùng chung dữ liệu cho wordmark và V; không phụ thuộc font và không nhúng bitmap. Nguồn khớp [vector đã duyệt](evidence/verune-uppercase-b-vector/lettering-source.json).
- Header/footer công khai, đăng nhập/đăng ký, sidebar ba vai trò, menu mobile và sidebar thu gọn dùng component mới. Vị trí wordmark nhỏ tăng112→128 px; panel auth224 px giữ nguyên. Màu kế thừa theo Forest & Ink/Graphite.
- Public SVG wordmark/V và favicon được đồng bộ. Bổ sung ICO16/32/48, PNG32, Apple icon180; HTML khai báo đầy đủ. SVG favicon dùng nền Forest và V giấy, rõ cả nền trình duyệt sáng/tối. Các bản Graphite/giấy là nguồn duyệt, không tự tạo cơ chế đổi icon theo theme.
- Ảnh social SVG và PNG1200×630 dùng cùng chữ mới, descriptor và by Pyneath. Tên trong câu văn, accessible labels, tiêu đề và metadata vẫn Verune theo quyết định đã duyệt.
- Lưu board ba hướng, vector master và bằng chứng duyệt vào repository. Những board ghi chờ duyệt trước đây là lịch sử; checkpoint23 là trạng thái hiện hành.

Không đổi API/backend/contracts/Agent, auth, dữ liệu, migration, dependency, route, cloud hoặc CI/CD. Các tệp người dùng trong `docs/bao-cao` không thuộc thay đổi.

## Kiểm chứng local

| Hạng mục | Kết quả |
|---|---|
| Web unit / boundary | 81/81 +2/2 |
| Web lint / build | Đạt; cảnh báo chunk PDF/index hiện có |
| Playwright landing/navigation Chromium | 15/15 |
| Axe bổ sung trên ảnh/luồng branding | 18 lượt, zero violations |
| So nguồn đã duyệt với runtime/public/social | Khớp path sáu chữ; V và E đồng nhất |
| Icon links và distribution | 4 link đọc200; đủ8 tài nguyên public hiện hành trong build |
| Visual | 58 ảnh, 29 cặp; không page errors, tràn ngang hoặc cắt glyph |

[Bằng chứng máy đọc](evidence/verune-wordmark-integration/validation.json), [ảnh so sánh](evidence/verune-wordmark-integration/compare.html). Before/after chạy cùng API fixture tổng hợp, code baseline, kích thước và chủ đề. Không thay dữ liệu doanh nghiệp hoặc gọi backend để tạo hồ sơ; ảnh là kiểm chứng nhận diện, không phải smoke backend. CI feature/PR vẫn chạy toàn bộ gates cho commit bàn giao, gồm live-stack API/Agent/PostgreSQL/Playwright; kết quả cuối lưu ở mô tả PR và checkpoint local để tránh commit lặp kích hoạt CI.

## Bàn giao và khôi phục

Mở **draft PR vào develop** rồi dừng. Không chạy CD, merge hoặc cập nhật URL staging. Vercel Git deploy bị tắt theo cấu hình hiện có; feature/PR CI bỏ qua bước gọi CD. Khi cần hoàn tác sau một lần tích hợp được duyệt, revert commit nhận diện; không cần rollback database. Favicon/ảnh chia sẻ có thể chịu cache trình duyệt hoặc nền tảng khi phát hành sau này, nên kiểm chứng tài nguyên bằng URL/nội dung thay vì chỉ tab đang mở.

Checkpoint: [23-p07-checkpoint.md](23-p07-checkpoint.md), `.openai/verune-wordmark/handoff.json`. Đợi người dùng duyệt trước khi chuyển ready, merge hoặc deploy.
