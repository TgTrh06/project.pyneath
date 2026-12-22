# Checkpoint CI/CD liên tục

## Phạm vi đã duyệt

Triển khai CI/CD liên tục trên develop/staging và chuẩn bị main/production. CI đủ 5 Gate trước CD; GitHub Actions điều phối Agent → API → Web → smoke. PR tính năng dùng Squash; release develop → main dùng Merge commit. Admin cũng tuân thủ PR/checks, không force-push/xóa nhánh. Người dùng tự merge release PR, không có bước duyệt deploy thứ hai. Khi lỗi dừng chuỗi; không tự rollback database. GitHub Summary/Deployment là nơi thông báo.

Đợt này được phép sửa mã CI/CD, cấu hình GitHub/Vercel liên quan, đi qua PR cấu hình vào develop bằng Merge commit để đồng bộ lịch sử ban đầu, kiểm chứng staging tự động rồi mở draft PR vào main. Không merge main, không deploy production.

## C0 · Bắt đầu

Nguồn develop 8d074e8664aaa9313a59c97b2e0045a3889277b2; main 2d23ba9df6dc551c13dd94eb06ef40e7d3db49fc. Main có một merge commit riêng nhưng tree giống tổ tiên chung, 53 commit phía develop. Worktree sạch khi bắt đầu. Tạo codex/continuous-cicd từ github/develop và merge github/main không xung đột: 7a71fca, không đổi nội dung.

GitHub chỉ có staging, chưa có production environment hoặc repository secrets. Hai nhánh chưa có protection/rulesets. Staging CD trước đã đạt trên 8d074e8; Vercel và Railway đang hoạt động. Credentials production cần người dùng nhập trực tiếp, không lấy từ chat hoặc ghi vào repo.

## Tiếp tục

C1 sửa workflow/scripts/tests và tài liệu. C2 kiểm thử local. C3 PR cấu hình/CI và quy tắc GitHub. C4 merge PR vào develop, theo dõi CI tự kích hoạt CD, kiểm chứng alias/smoke/runtime. C5 mở draft release PR main và kiểm toán bàn giao. Cập nhật checkpoint trước các mốc remote; lưu log/trạng thái thực thi trong .openai/continuous-cicd-* (ignored), không ghi secret.

## C1 · Triển khai và C2 · Kiểm thử

CI dispatch CD bằng GITHUB_TOKEN sau 5 Gate và Release policy; PR không deploy. Resolver chờ CI tổng hoàn tất, kiểm chứng đúng workflow/repo/branch/SHA và HEAD. Bằng chứng release dùng Git tree khớp staging deploy của github-actions đã success. Main PR chỉ đến từ develop.

Railway CLI CI=true chỉ chờ build; wrapper mới upload JSON, lấy ID rồi poll đúng ID đến SUCCESS, lưu ID trong output. Vercel candidate được smoke trước alias develop; final smoke kiểm tra runtime API URL, sáu showcase, guards và CORS. Summary ghi partial failures và recovery references. Vercel Git auto-deploy tắt trong vercel.json.

Tooling 36/36 đạt, actionlint 1.7.12 đạt cả workflow, git diff --check đạt, pnpm lint và pnpm build đạt. Smoke mới trên staging hiện có đạt, gồm JS API URL và CORS. Không sửa mã nghiệp vụ, schema DB hoặc dependencies. GitHub/Vercel/Railway remote chưa được thay đổi trong C1/C2.

Baseline .openai/continuous-cicd-baseline.json ghi main SHA cùng production Railway deployment IDs và Vercel deployment ID trước thay đổi để kiểm toán cuối. scripts/cicd-settings.cjs xuất cấu hình mặc định, chỉ áp dụng khi dùng --apply; không xử lý secrets. Main ruleset chỉ merge, develop cho merge/squash để đồng bộ ancestry, không có bypass; 6 required checks gồm Release policy và 5 Gate, app integration GitHub Actions 15368 đã xác minh từ check thực tế.

## C3–C5 · Sau commit

Tiếp tục mở draft PR codex/continuous-cicd → develop, theo dõi đủ CI, áp dụng policies/environment và cấu hình production IDs/URLs (hai token để người dùng nhập). Chuyển PR bootstrap ready và merge commit sau CI, không squash để giữ main ancestry. Theo dõi CI push develop tự dispatch CD, không tự chạy CD thủ công để thay bằng chứng tự động. Khi stage đạt và alias/runtime đúng, mở draft PR develop → main và theo dõi checks. Không merge main. Trạng thái động, URLs, SHA và kết quả kiểm toán ghi .openai/continuous-cicd-state.json; checkpoint commit này không tự ghi SHA của chính nó.

## C3–C5 · Bằng chứng và sửa hồi quy release

PR bootstrap #19 merge bằng Merge commit 1788ebb. CI push 51026016761 đạt 5 Gate + policy; handoff tự tạo CD 51026886109 bởi github-actions[bot], thành công trên cùng SHA. Agent/API poll đúng ID SUCCESS, candidate/alias/final smoke đạt. Alias staging trỏ dpl_A5VEc2ZeLW8T145oVFPi7g98ikiM; chỉ một Vercel deployment source CLI cho SHA. Trình duyệt xác nhận 6 showcase, login, đúng API và không JS errors. Rulesets 30205080/30205081 active/no bypass/strict6checks; environments branch-limited. Production IDs/URLs đã cấu hình, hai deploy tokens còn cần người dùng nhập. Audit production deployments và main giữ nguyên baseline.

Draft release #20 đã mở. CI release phát hiện GitHub tự tạo Environment deployment bằng GITHUB_TOKEN có performed_via_github_app=null và creator github-actions[bot] (id 41898282), khác fixture ban đầu. Nhánh codex/cicd-release-evidence sửa provenance: nhận danh tính app hoặc bot chuẩn, đồng thời bắt buộc success status liên kết đến CD run trong đúng repo/path/branch/SHA, đã completed/success. Không bỏ cổng staging tree. Có test null app, CD sai nguồn/SHA/trạng thái và log URL giả. Đi qua PR riêng vào develop bằng Squash rồi kiểm chứng lại CD tự động; không sửa trực tiếp main hoặc bỏ protection. Checkpoint động tiếp tục .openai/continuous-cicd-state.json.
