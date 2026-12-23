# P06 · Checkpoint

Nhánh `feat/smart-upload`, baseline develop `709c38fab5a4366c182429ae5499ff4d186b0fc8`, P05 production `4284d0c` qua PR#25. Người dùng duyệt toàn bộ A: frontend/backend/contracts/Agent, migration, checkpoint, kiểm thử, Master Plan, ảnh và draft PR vào develop. **Chưa merge hoặc deploy P06.**

## Trạng thái

| Mốc | Kết quả |
|---|---|
| C0 | Baseline P05 và AC16–AC20/AC25 đã đối chiếu. Các thay đổi `docs/bao-cao` thuộc người dùng, không sửa/stage. |
| C1 | Contracts; bốn bảng nháp/object/job/evidence operation; migration0004 + snapshot/journal; schema drift probe không sinh thay đổi. |
| C2 | Upload chung, tự động/thủ công nội bộ, phân loại tệp, xem trước30 phút, nháp7 ngày/cảnh báo48 giờ, phần chưa chọn giữ lại. |
| C3 | Receipt/bundle cùng transaction; claim, lease, heartbeat, phục hồi restart; sửa/thử lại từng nhóm lỗi. Tệp ghi dở có storage key giữ chỗ. |
| C4 | Action Center, lịch sử chia sẻ, bằng chứng riêng nguồn, quyền chủ tệp/chủ đề/nhà cung cấp. Message đã giải quyết dùng làm căn cứ ngoại lệ và rủi ro. |
| C5 | Kế thừa nguồn chọn lọc, đánh giá toàn bộ phiên mới, nguồn bất biến, duy nhất phiên con. Khóa và so lại vendor/PO/GRN sau Agent; không tiếp nhận kết quả đã lỗi thời. |
| C6 | So sánh hai phiên: nguồn trước/sau, giá trị/chênh lệch, chỉ ghép dòng có tham chiếu PO duy nhất. Admin giữ toàn quyền đã duyệt. |
| C7 | API/PG17 **89/89**, API/PG18 **89/89**, Web **79 +2**, Agent **30**, tooling **38**; lint/build/security gate theo allowlist repo đạt. Không thêm dependency. |
| C8 | P05→P06 giữ nguyên dữ liệu20 bảng cũ; dumpPG17→restorePG18 đủ24 bảng/cột/default/nullability/ràng buộc/counts. Đọc lại bằng ứng dụng, chi tiết và SHA-256 bytes nguồn khớp. |
| C9 | **38/38 Chromium/Axe** trên mã cuối. Gồm nộp một phần, mất phản hồi sau server commit, reload vẫn giữ phần còn lại và bằng chứng không đổi nguồn. Auth/rate-limit và strict console-error checks giữ nguyên. |
| C10 | **44 ảnh** fixture không có Axe violations/page errors/overflow; đã xem trực tiếp desktop và mobile dark. Master Plan, roadmap, đặc tả và compare.html đã cập nhật. |
| C11 | Chuẩn bị commit/push và draft PR develop. CI remote chưa được ghi nhận tại checkpoint này; xem handoff và checks của PR để biết kết quả mới nhất. |

## Bằng chứng

- [Đặc tả P06 và các lựa chọn kỹ thuật](22-p06-smart-upload.md).
- [44 ảnh so sánh P05/P06](evidence/smart-upload/compare.html): 12cặp ba vai trò ở1366/390 sáng/tối, thêm1920/768 và Action Center/timeline/evidence/version diff.
- Log và handoff local: `.openai/p06/`. `api-pg17.log`, `api-pg18.log`, `full-browser.log`, `web-unit.log`, `agent-tests.log`, `tooling.log`, `audit.log`, `schema-drift.log`, `migration-proof.json`, `restore.log`, `restore-readback.log`, `visual-report.json`.
- Hạn chế được ghi rõ: ảnh dùng fixture; nghiệp vụ dùng stack thật. Security gate dùng allowlist hiện có. Build giữ cảnh báo chunk PDF/Zod của toolchain. Không báo tất cả advisory bằng0.

## Tiếp tục khi bị ngắt

1. Đọc `git status`, checkpoint và `.openai/p06/handoff.json` nếu đã có. Không tạo nhánh khác, không force-push.
2. Kiểm tra PR đang mở cho head `feat/smart-upload`, base `develop`; giữ draft. Nếu đã push, theo dõi đúng SHA/checks trước khi thay đổi tiếp.
3. Nếu CI lỗi, đọc log, sửa đúng nguyên nhân và chạy lại phần bị ảnh hưởng. Giữ migration0004 nhất quán với snapshot và không thay chính sách auth/audit để làm test qua.
4. Sau CI, cập nhật trạng thái vào mô tả PR/handoff, tránh commit tài liệu lặp chỉ để ghi trạng thái từng run. Bàn giao link PR, ảnh, kết quả và dừng để người dùng đánh giá.
5. Không merge, phát hành hoặc chạy CD. Không thêm tệp `docs/bao-cao` vào commit.

## Runtime cục bộ

Task dùng PostgreSQL17 `pyneath-p06-pg17` ở55436, PG18 `pyneath-p06-pg18` ở55438 và Agent `pyneath-p06-agent` ở8090. API test8081, Vite kiểm chứng4173, UI baseline4174 và P06 4175. Baseline worktree `.openai/p06/baseline` tại709c38f, có junction node_modules. Khi dọn chỉ dừng/xóa tài nguyên của P06; không chạm các container invoice-recon có sẵn hoặc tệp báo cáo của người dùng.
