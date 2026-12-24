# VERUNE · B · Đằm chắc — bản vector đã duyệt

**Đã duyệt vector và tích hợp vào sản phẩm** trên `feat/verune-wordmark`; xem [bàn giao](../../25-p07-wordmark-integration.md) và [ảnh trước/sau](../verune-wordmark-integration/compare.html). Chưa merge/deploy. Trang duyệt trong thư mục này giữ nguyên trạng thái lúc duyệt vector làm lịch sử; giới hạn dừng bên dưới là phạm vi vòng chuẩn hóa trước lần duyệt tích hợp.

Người dùng chọn **B · Đằm chắc** từ bộ ba serif mềm viết hoa, duyệt chuẩn hóa vector và favicon lấy từ chữ V, cập nhật checkpoint rồi dừng **trước khi tích hợp**.

[Trang duyệt](review.html) · [Bản xem logo](logo-preview.png) · [Favicon kích thước thực](favicon-proof.png).

## Nguồn và cách chuẩn hóa

Nét chữ được số hóa từ logo B trên `../verune-uppercase-soft-serif/exploration-board.png`; `selected-b-reference.png` lưu vùng tham chiếu nguyên bản. Đường bao được làm mượt và fit thành các đường cong Bézier; giữ dáng serif mềm của mẫu đã chọn. Hai chữ E dùng một master, R được cân về baseline, U giữ overshoot nhẹ. Đây không phải chuyển sang một font hệ thống hoặc font thương mại khác.

`lettering-source.json` lưu path của V/E/R/U/N, vị trí sáu chữ, kích thước, nguồn tham chiếu và bảng màu. Các SVG tự chứa bằng path, không có `<text>`, ảnh nhúng, script, filter hoặc font ngoài. Bản này là chuẩn hóa từ mẫu raster và vẫn cần người dùng duyệt đường nét/quang học trước khi đưa vào sản phẩm.

## Tài nguyên

| Tệp | Dùng cho |
|---|---|
| `verune-b-wordmark.svg` | Master `currentColor`, phù hợp SVG inline. |
| `verune-b-wordmark-ink.svg` | Logo Ink `#222b27` trên nền sáng. |
| `verune-b-wordmark-forest.svg` | Logo Forest `#102f28` trên nền sáng. |
| `verune-b-wordmark-reversed.svg` | Logo giấy `#f8f7f2` trên nền tối. |
| `verune-b-v.svg` | V độc lập, **cùng path** với V đầu wordmark. |
| `favicon-{forest,graphite,paper}.svg` | V trong khung vuông bo góc, ba nền. |
| `favicon-{theme}-{size}.png` | Mỗi nền có 16/24/32/48/64/180/192/512 px; tổng 24 PNG. |
| `favicon.ico` | Đủ ba frame 16/32/48 px. |
| `wordmark-{ink,forest,reversed}-1280.png` | Ba bản wordmark PNG nền trong, rộng 1280 px. |

V trong favicon được căn giữa theo đường bao trong ô 128×128, vùng chữ 92×82; không thêm stroke hoặc nắn lại chữ riêng cho từng cỡ. Hai phiên bản màu sáng/tối dùng cùng một V. Các PNG được Chromium render từ SVG, ICO đóng gói từ cùng nguồn xuất.

## Quy tắc đề xuất

- Giữ tỷ lệ, không kéo ngang/dọc, thêm stroke, bóng, hiệu ứng hoặc đổi riêng một chữ.
- Khoảng trống quanh wordmark ít nhất **¼ chiều cao chữ hoa**.
- Wordmark đề xuất rộng tối thiểu **128 px**. Không gian nhỏ hơn dùng V. Mức tối thiểu này đã xem trên board, còn cần kiểm tra trong layout thật sau khi được duyệt tích hợp.
- Logo viết **VERUNE**. Câu văn, descriptor **Invoice & Document Reconciliation**, **by Pyneath** và tagline **Verune brings every document into agreement.** giữ cách viết đã duyệt.
- `currentColor` chỉ kế thừa màu khi inline; khi dùng `<img>` chọn tệp có màu tường minh.
- Trang `review.html` có sidebar/header giả lập để duyệt; không phải ảnh staging mới.

## Kiểm chứng

- 8 SVG tự chứa; thứ tự sáu chữ đúng `VERUNE`; hai E cùng path; V trong V độc lập và ba favicon khớp master wordmark.
- Bounds của năm master nằm trong viewBox; không cắt đường nét.
- 24 PNG đúng kích thước, giải mã đủ ba frame ICO; nét V liền, không chạm mép ở 16/24/32/48/64 px trên cả ba nền (15 lượt).
- Board Chromium tại 360/390/768/1440 px không tràn ngang, không lỗi JavaScript/tài nguyên; hiển thị favicon đúng 16/24/32/48/64 CSS px ở zoom 100%.
- Ảnh kiểm chứng: `review-desktop.png`, `review-mobile.png`, `vector-proof.png`, `favicon-proof.png`, `logo-preview.png`.
- Báo cáo: `.openai/p07/c1-uppercase-vector-validation.json`; nguồn tái tạo trong `.openai/p07/vectorize-uppercase-b.py`, `build-uppercase-vector-review.cjs`, `validate-uppercase-vector.cjs`, `check-uppercase-raster.py`. Các công cụ dùng dependency đã có; không cài gói mới.

## Điểm dừng

**Chờ duyệt bản vector/favicon.** Chưa sửa ứng dụng hoặc tài nguyên `public/`; chưa commit/push, mở PR, merge hoặc deploy. Logo Verune B cũ vẫn chạy trên staging P07. Việc người dùng chọn hướng B và duyệt chuẩn hóa không cấp quyền tự tích hợp.
