# 03 — CI/CD, Vận hành Docker, Railway & Vercel

## 1. Quy trình CI 5 Cổng (`.github/workflows/ci.yml`)

Workflow `CI` kích hoạt khi push lên `main`, `develop`, `feat/**` hoặc `codex/**`, khi tạo hoặc cập nhật pull request vào `main` hay `develop`, hoặc chạy thủ công qua `workflow_dispatch`. Nhóm `concurrency` (`ci-${{ github.ref }}`, `cancel-in-progress: true`) tự động hủy các lượt chạy cũ trên cùng nhánh PR để tiết kiệm tài nguyên.

| Gate | Tên Job | Thành phần & Lệnh chính |
|---|---|---|
| **Gate 1** | `lint-build-security` | Node 22 + pnpm `10.32.1`, `pnpm install --frozen-lockfile`, `pnpm lint` (bao gồm `check-boundaries.cjs`), `pnpm build`, `pnpm test:tooling`, `pnpm audit:security` |
| **Gate 2** | `agent-ocr-tests` | Python `3.12`, cài đặt `tesseract-ocr` + `tesseract-ocr-vie`, kiểm tra `tesseract --list-langs`, chạy `pytest services/agent-service/tests -v` (`AGENT_LLM_MODE=deterministic`) |
| **Gate 3** | `web-unit-tests` | Node 22 + pnpm `10.32.1`, biên dịch `@pyneath/contracts`, chạy `pnpm --filter @pyneath/web test` (Vitest + kiểm tra ranh giới frontend) |
| **Gate 4** | `api-postgres-tests` | Dịch vụ `pgvector/pgvector:pg17` (có `pg_isready` healthcheck), `db:migrate` (`0001_pyneath_reconciliation.sql`), `node apps/api/scripts/check-test-database.cjs`, `pnpm --filter @pyneath/api test` (0 skip) |
| **Gate 5** | `e2e-live-stack` | Phụ thuộc Gate 1–4; khởi động PG17 + `agent-service` (`:8090` có Tesseract `vie+eng`) + `api` (`:8081`) + Vite Web (`:4173`), chạy Playwright Chromium với 2 workers: landing, design system, navigation, toolbar, workspace và reconciliation live (`PYNEATH_E2E_LIVE=1`), kèm Axe WCAG AA; tải lên artifact `.openai/playwright-report` & logs khi lỗi |

---

**Luồng CI/CD theo nhánh**

| Nhánh | GitHub Environment | Railway environment | Vercel project / target |
|---|---|---|---|
| `develop` | `staging` | `staging` | `pyneath` / Preview, branch `develop` |
| `main` | `production` | `production` | `pyneath` / Production |
| Nhánh tính năng, PR | Chỉ chạy CI | Không deploy | Không deploy qua CD này |

CI có thêm check `Release policy`. PR vào `main` chỉ được đến từ `develop` của chính repository; nội dung toàn bộ Git tree phải khớp một deployment staging của GitHub Actions đã thành công. So sánh tree cho phép SHA merge commit khác SHA staging, nhưng không cho thêm thay đổi chưa kiểm chứng. Production CD kiểm tra lại bằng chứng này. Deployment cũ đã chuyển sang `inactive` chỉ hợp lệ nếu từng `success`; deployment lỗi, pending hoặc nguồn khác không được dùng làm bằng chứng. GitHub có thể trả app=null cho Environment deployment tạo bằng GITHUB_TOKEN: nhận app GitHub Actions hoặc bot chuẩn và bắt buộc đối chiếu success log URL với CD workflow đã hoàn tất thành công trên đúng repository, develop và SHA.

Sau khi cả 5 Gate và Release policy đạt, job `Request CD after all gates` chỉ chạy trên sự kiện push `develop`/`main`. Job có quyền `actions: write` riêng để gửi `workflow_dispatch` cho CD, mang theo `ci_run_id` và `expected_sha`. PR/nhánh tính năng không kích hoạt CD. Không dùng `workflow_run`, nên staging hoạt động trước khi workflow mới có trên nhánh mặc định. CI và CD vẫn là hai lượt chạy độc lập; CD đỏ không biến kết quả kiểm thử đã đạt thành thất bại.

CD xác minh CI từ đúng file `.github/workflows/ci.yml`, repository, nhánh, SHA và sự kiện push/manual CI. CI phải hoàn tất với `success`. Khi handoff đến sớm, resolver chờ tối đa 24 lượt cách 5 giây cho trạng thái tổng CI; không coi `in_progress` là đạt. Commit phải còn là HEAD trước khi chọn môi trường và sau thời gian chờ queue. Concurrency theo nhánh giữ các deployment tuần tự, không tự hủy một deployment đang chạy.

Khi chạy CD thủ công, chọn ref `develop` hoặc `main`. Workflow tìm CI thành công của đúng commit, đúng nhánh và đúng repository, loại kết quả PR. Nếu chưa có CI phù hợp, CD dừng trước khi dùng deployment secrets. Tên nhánh quyết định environment, không có tùy chọn ghi đè staging thành production.

Chạy CI thủ công không tự deploy; sau CI có thể chạy CD thủ công để khôi phục có kiểm soát. Retry failed jobs giữ nguyên commit của lượt chạy nhưng vẫn kiểm tra HEAD trước khi dùng cloud credentials.

Một job deploy dùng GitHub Environment đã chọn và thực hiện các bước tuần tự.

1. Kiểm tra đủ cấu hình và `RAILWAY_ENVIRONMENT` trùng environment đã chọn. Không có giá trị mặc định production.
2. Cài Railway CLI `5.91.2` và Vercel CLI `69.7.0` đã ghim phiên bản.
3. Upload Agent từ `services/agent-service` với `--path-as-root`, lấy deployment ID và poll **đúng ID** đến `SUCCESS`.
4. Upload API từ gốc monorepo; chờ đúng deployment ID đạt `SUCCESS` rồi mới tiếp tục.
5. Chờ `API_URL/health/ready` trả JSON có `status` bằng `UP`, tối đa 40 lần, nghỉ 3 giây giữa lần thử. Mỗi request có timeout 10 giây.
6. Lấy cấu hình Vercel project và deploy Web. Build nhận `VITE_API_URL=${API_URL}/api/v1` tường minh.
7. Với staging, smoke candidate Preview trước khi chuyển alias cố định; sau đó smoke URL cố định. Kiểm tra HTML, entry JS trỏ đúng API, sáu showcase, chặn truy cập chưa đăng nhập và CORS/session từ origin Web cố định.
8. Ghi Summary cả khi thất bại: CI proof, SHA, URL, deployment ID Agent/API và kết quả từng bước. Dừng chuỗi khi lỗi; retry/rollback sau khi rà soát trạng thái thực tế. Không tự rollback database.

`CI=true` cũng khiến Railway CLI chỉ chờ build. Helper `deploy-railway.cjs` dùng `up --detach --json` để lấy ID, sau đó poll `deployment list --json` cho đúng ID tối đa 180 lượt cách 5 giây. Không trả thành công chỉ vì upload/build xong hoặc vì một deployment khác đang healthy. Trạng thái runtime lỗi làm bước thất bại. Vercel Hobby dùng một project `pyneath` cho cả hai nhánh.

| GitHub Environment | Lấy cấu hình Vercel | Deploy Vercel |
|---|---|---|
| `staging` | `pull --environment=preview --git-branch=develop` | `deploy --environment=preview`, không có `--prod` |
| `production` | `pull --environment=production` | `deploy --prod` |

Preview thêm metadata `githubDeployment=1`, `githubCommitRef=develop` và commit SHA đã qua CI. Hai môi trường dùng cùng `VERCEL_PROJECT_ID` của `pyneath` và cùng `VERCEL_ORG_ID`. Tên service Railway vẫn riêng theo bảng bên dưới. Không cần tạo project `pyneath-staging` hoặc Custom Environment có trả phí.

Trên Vercel `pyneath`, thêm `VITE_API_URL` vào Preview, giới hạn Git Branch là `develop`, với URL API staging kèm `/api/v1`. Giữ nguyên giá trị Production đang có. CLI cũng truyền URL từ GitHub `API_URL` qua `--build-env`. Sau khi thay đổi biến cần deployment mới để có hiệu lực.

Dùng URL theo nhánh ổn định cho staging, dạng `https://pyneath-git-develop-<scope-slug>.vercel.app`. Scope slug là slug team/account trên Vercel, không phải tên hiển thị hoặc GitHub username. Dùng URL thực tế nếu đã có deployment của nhánh, kiểm tra lại alias trên Dashboard sau lần deploy đầu. URL theo commit thay đổi theo mỗi deployment nên không phù hợp để cấu hình một origin cố định.

`vercel.json` đặt `git.deploymentEnabled: false`: GitHub Actions là nguồn điều phối deploy. Staging CLI trả URL candidate, được smoke trước; `alias set` chuyển URL `pyneath-git-develop-…vercel.app` sang candidate đó. Helper chỉ cho phép alias dạng develop của đúng tiền tố project, không cho dùng thao tác này trên production/domain production. Production giữ `deploy --prod` và kiểm chứng URL production hiện có. Không thay chính sách bảo vệ Vercel.

Preview có thể được bảo vệ bằng Vercel Authentication. Smoke test hỗ trợ tùy chọn GitHub Environment secret `VERCEL_AUTOMATION_BYPASS_SECRET` ở staging. Khi có secret, chỉ request Web staging nhận header `x-vercel-protection-bypass`, không gửi tới Railway API, không theo redirect và không dùng ở production. Không tạo hoặc xoay secret bảo vệ project bằng workflow này. Nếu chưa có secret và Web trả 401/403, smoke báo lỗi hướng dẫn cấu hình. Bypass cho automation không tự đăng nhập người dùng trong trình duyệt và không vượt qua đăng nhập nghiệp vụ của Pyneath.

Tên service Railway được ánh xạ cố định theo environment, không cần thêm GitHub secrets cho tên service.

| Nhánh | Environment | API service | Agent service |
|---|---|---|---|
| `develop` | `staging` | `api-staging` | `agent-service-staging` |
| `main` | `production` | `api` | `agent-service` |

Trong Railway staging, `API_DATABASE_URL` tham chiếu `DATABASE_URL` của `Postgres-staging` bằng Reference Variable. `API_AGENT_SERVICE_URL` trỏ tới private hostname thực tế của `agent-service-staging`, thông thường là `http://agent-service-staging.railway.internal:8090`. Đặt `PORT=8090` ở Agent nếu sử dụng cổng này. Không đổi tên service production.

**Secrets và biến cấu hình**

Tạo GitHub Environment `staging` và `production` trong Repository Settings → Environments. Mỗi environment chứa cùng tên cấu hình nhưng giá trị tương ứng với tài nguyên riêng.

| Environment secret | Giá trị |
|---|---|
| `RAILWAY_TOKEN` | Railway Project Token giới hạn vào environment tương ứng |
| `RAILWAY_PROJECT_ID` | Project chứa các service cần triển khai |
| `RAILWAY_ENVIRONMENT` | `staging` hoặc `production`, khớp GitHub Environment |
| `VERCEL_TOKEN` | Token có quyền trên Vercel project tương ứng |
| `VERCEL_ORG_ID` | Team/account sở hữu Vercel project |
| `VERCEL_PROJECT_ID` | Cùng Project ID của `pyneath` trong cả hai GitHub Environment |

| Environment variable | Giá trị |
|---|---|
| `WEB_URL` | HTTPS origin của Web, không dấu `/` cuối |
| `API_URL` | HTTPS origin của API, không `/api/v1` và không dấu `/` cuối |

Các job phải truy cập được GitHub Environment để nhận secrets. Không đặt token trong mã nguồn hoặc chat. Không lưu token Railway/Vercel trong biến `VITE_*`, vì biến Vite có thể xuất hiện trong bundle trình duyệt. Token Vercel truyền qua environment, không qua tham số dòng lệnh. Workflow hiện không cấu hình fallback sang các tên secret có hậu tố `_STAGING`. Nếu gói GitHub không hỗ trợ Environment cho repository riêng tư, cần điều chỉnh cơ chế secrets tường minh trước khi dùng.

Deployment branches cho `staging` chỉ nhận `develop`, `production` chỉ nhận `main`. Không có required reviewers cho deployment: thao tác merge PR vào main là quyết định phát hành; CI/CD sau đó tự chạy. Quy tắc này được cấu hình trên GitHub, không chỉ trong YAML.

Repository rulesets bắt buộc PR, đủ 5 Gate và Release policy, nhánh cập nhật với nhánh đích; cấm force-push/xóa develop/main và không có bypass actors, kể cả Admin. Không bắt buộc người thứ hai duyệt. PR tính năng dùng Squash; release develop → main dùng Merge commit. PR bootstrap và PR đồng bộ lịch sử main → develop dùng Merge commit để bảo toàn ancestry; vì vậy develop cho phép cả merge và squash, với quy trình chọn theo loại PR. Main chỉ cho Merge commit; repository tắt Rebase merge.

**Chuẩn bị dịch vụ và dữ liệu**

Railway staging có instance API, Agent, PostgreSQL và vùng lưu trữ chứng từ riêng. Nếu duplicate environment từ production, rà soát lại toàn bộ reference và credentials để staging không dùng database/bucket thật.

Service API (`api-staging` trên staging, `api` trên production) build từ gốc monorepo. Trong Railway, đặt Config File Path thành `apps/api/railway.json` để áp dụng Dockerfile, pre-deploy migration và healthcheck đúng cấu hình. Agent dùng root `services/agent-service` của archive và `railway.json` trong đó. Giữ tên service theo bảng ánh xạ ở trên. Bộ chọn trong workflow lấy từ output đã kiểm chứng của resolver.

API có pre-deploy command `node scripts/migrate.cjs`. Trước lần deploy thực tế phải xác minh `API_DATABASE_URL` của từng environment. Setup này không yêu cầu xóa schema hoặc sao chép dữ liệu staging sang production. Thay đổi migration mất dữ liệu cần kế hoạch riêng trước khi merge.

Trên Vercel giữ Root Directory ở gốc repo, Git connection và Production Branch main. Cấu hình versioned tắt Git auto-deploy; CLI vẫn deploy sau CI. Biến Vite theo environment và domain production giữ nguyên.

Trên Railway, hai service staging vẫn có thể để không nối Git vì Actions sẽ tải mã lên bằng CLI. Các service production giữ nguyên cấu hình từ xa.

**Lần đưa workflow mới vào sử dụng**

Triển khai từ nhánh codex/continuous-cicd qua PR bootstrap vào develop. Merge commit bảo toàn lịch sử main ban đầu vốn chỉ có một merge commit riêng không khác tree tổ tiên chung. Sau merge, quan sát CI push develop tự dispatch CD và kiểm chứng staging/candidate/alias/runtime. Mở draft PR develop → main sau khi staging đạt; người dùng tự kiểm tra và merge để phát hành production.

GitHub Environment production cần bộ secrets riêng. ID/project và tên environment có thể cấu hình trước. Hai giá trị cần người dùng nhập trực tiếp vào GitHub là Railway Project Token scope production và Vercel access token; không gửi qua chat, không đưa session token CLI ngắn hạn vào CI. CI/CD production chỉ sẵn sàng khi đủ cấu hình; thiếu setting sẽ dừng trước cloud command. Phiên làm việc này không merge main/deploy production.

**Kiểm tra cấu hình cục bộ**

Chạy `pnpm test:tooling`: 38 tests, bao phủ handoff CI chưa hoàn tất, nguồn CI/SHA/HEAD không khớp, staging proof full-tree/CD provenance (kể cả app=null), PR sai nguồn, runtime Railway failure/timeout, alias staging, frontend sai API, CORS, giới hạn gửi bypass secret và GitHub rulesets/environment policies. Actionlint 1.7.12 kiểm tra YAML/expressions. CI trên PR và commit sau merge vẫn chạy đủ lint/build/audit, Python Tesseract, web unit, API/PostgreSQL và 32 Chromium live-stack/accessibility tests. Kết quả remote và trạng thái bootstrap xem checkpoint 16 và .openai/continuous-cicd-*.json/log.

Nguồn tham khảo: [GITHUB_TOKEN với workflow_dispatch](https://github.blog/changelog/2022-09-08-github-actions-use-github_token-with-workflow_dispatch-and-repository_dispatch/), [Railway CLI up](https://docs.railway.com/cli/up), [Vercel external pipelines](https://vercel.com/docs/git/external-pipelines), [Git deploymentEnabled](https://vercel.com/docs/project-configuration/git-configuration), [Protection Bypass for Automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation).

---

## 3. Ngăn xếp Docker Compose (`docker-compose.yml`)

File `docker-compose.yml` hợp nhất toàn bộ dịch vụ phát triển/đánh giá cục bộ trong một lệnh duy nhất:

| Dịch vụ | Image / Build | Cổng Host | Vai trò |
|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg17` | `127.0.0.1:5434` | Cơ sở dữ liệu PostgreSQL 17 |
| `minio` | `minio/minio:latest` | `127.0.0.1:9000` (API), `:9001` (Console) | Kho lưu trữ S3 cục bộ |
| `minio-init` | `minio/mc:latest` | — | Tự động tạo bucket `pyneath-documents` |
| `migrate` | `apps/api/Dockerfile` | — | Chạy one-shot `node scripts/migrate.cjs` |
| `agent-service` | `services/agent-service/Dockerfile` | nội bộ `:8090` | FastAPI + LangGraph + `tesseract-ocr` (`vie+eng`) |
| `api` | `apps/api/Dockerfile` | `127.0.0.1:8081` | NestJS Core API (`/tmp/pyneath-storage` fallback thuộc quyền `node:node`) |
| `web` | `apps/web/Dockerfile` | `127.0.0.1:8080` | Nginx phục vụ React build & proxy `/api/v1` |

---

## 4. Vận hành Hạ tầng Railway & Vercel

### 4.1 Cấp phát Railway Storage Bucket & Reset Schema Nền tảng

1. **Tạo S3 Storage Bucket trên Railway:**
   - Tạo Bucket mới qua Railway MCP (`create-bucket`) hoặc Railway Dashboard, lấy thông tin đăng nhập (`get-bucket-credentials`), sau đó gán các biến sau lên dịch vụ `api` (`set-variables`):
     - `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE=true`.
2. **Migration có kiểm soát theo môi trường.** Kiểm tra `API_DATABASE_URL` trước khi deploy. Sử dụng migration của ứng dụng trên đúng database. Không xóa schema production để khởi tạo staging. Nếu cần sửa lịch sử migration cũ, đánh giá riêng cùng phương án sao lưu/phục hồi trước khi thực hiện.
3. **Biến môi trường bắt buộc giữa Vercel & Railway:**
   - Trên **Vercel (`pyneath`)**: `VITE_API_URL=https://api-production-f39495da.up.railway.app/api/v1` (để trình duyệt và link tải tệp `#demo` gọi thẳng tới Railway API).
   - Trên **Railway `api`**:
     - `API_WEB_ORIGIN=https://pyneath.vercel.app`
     - `API_TRUST_PROXY=true`
     - `API_COOKIE_SAME_SITE=none`
     - `API_AGENT_SERVICE_URL=http://agent-service.railway.internal:8090` (hoặc URL nội bộ Railway của `agent-service`)
     - `API_AGENT_SERVICE_SECRET` khớp với `AGENT_INTERNAL_SECRET` trên `agent-service`.

### 4.2 Khắc phục sự cố Tesseract trên Windows vs Linux

- Máy trạm Windows phát triển không bắt buộc cài `tesseract.exe`. Khi thiếu `tesseract`, `agent-service` vẫn khởi động bình thường và chuyển sang chế độ fallback có gắn cảnh báo.
- Khi cần kiểm thử OCR Tesseract thực tế trên ảnh mờ tiếng Việt (kịch bản `S4_SCANNED_LOW_CONFIDENCE`), chạy qua Docker Compose (`agent-service`), WSL2, hoặc CI Gate 2/Gate 5 trên Ubuntu với `tesseract-ocr` + `tesseract-ocr-vie`.

---

## 5. Giám sát, Healthcheck, Logs & Kiểm thử Tải

- **Health Endpoints:**
  - Core API Liveness: `GET /health/live`
  - Core API Readiness (kiểm tra kết nối PostgreSQL): `GET /health/ready` → `200 {"status":"UP","service":"core-api","checks":{"database":"UP"}}`
  - Agent Service Health: `GET /health` → trả trạng thái `tesseractAvailable`, `tesseractLanguages` (`["eng","osd","vie"]`), `llmMode`, `llmLiveConfigured`.
- **Dashboard Chỉ số & Pipeline Logs (`#admin`):**
  - `GET /api/v1/reconciliation/metrics` cung cấp tổng số bộ chứng từ theo trạng thái, tỷ lệ tự động khớp, `fieldCorrectionRate` trung bình, số cảnh báo gian lận và nhật ký cấu trúc `pipelineLogs` trích từ `match_results.pipeline_trace`.
- **Kiểm thử tải & Phục hồi DB:**
  ```powershell
  # Kiểm thử tải HTTP với đường dẫn /api/v1/reconciliation/bundles & /api/v1/me/preferences
  pnpm.cmd test:load:core

  # Xác minh quy trình sao lưu & phục hồi cơ sở dữ liệu
  pnpm.cmd test:restore
  ```
