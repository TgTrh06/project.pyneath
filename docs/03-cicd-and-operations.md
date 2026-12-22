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

CD nhận kết quả CI từ `workflow_run`. Chỉ CI thành công cho sự kiện push hoặc chạy CI thủ công trên chính repository mới đủ điều kiện. PR thành công không kích hoạt deploy. Commit checkout là `head_sha` của CI, được so với HEAD hiện tại của nhánh. Lượt CI cũ bị bỏ qua nếu nhánh đã tiến lên commit mới. Trước khi gọi cloud CLI, job kiểm tra lại HEAD sau thời gian chờ queue hoặc phê duyệt environment, dừng nếu commit đã thay đổi. Concurrency theo nhánh giữ toàn bộ chuỗi deployment chạy tuần tự và không tự hủy deployment đang chạy.

Khi chạy CD thủ công, chọn ref `develop` hoặc `main`. Workflow tìm CI thành công của đúng commit, đúng nhánh và đúng repository, loại kết quả PR. Nếu chưa có CI phù hợp, CD dừng trước khi dùng deployment secrets. Tên nhánh quyết định environment, không có tùy chọn ghi đè staging thành production.

`workflow_run` chỉ được kích hoạt khi định nghĩa workflow có trên nhánh mặc định. Ở đợt đưa mã lên `develop` đầu tiên, `main` vẫn giữ CD cũ chỉ nhận push `main` và chạy thủ công; push `develop` chưa bật CD tự động mới. Phải xem đúng CI SHA trước khi quyết định chạy CD thủ công trên `develop`. Vercel Git integration có thể tự tạo Preview độc lập với GitHub CD.

Một job deploy dùng GitHub Environment đã chọn và thực hiện các bước tuần tự.

1. Kiểm tra đủ cấu hình và `RAILWAY_ENVIRONMENT` trùng environment đã chọn. Không có giá trị mặc định production.
2. Cài Railway CLI `5.91.2` và Vercel CLI `69.7.0` đã ghim phiên bản.
3. Deploy Agent theo tên service đã ánh xạ từ `services/agent-service` với `--path-as-root`, chờ deployment thành công.
4. Deploy API theo tên service đã ánh xạ từ gốc monorepo, chờ deployment thành công.
5. Chờ `API_URL/health/ready` trả JSON có `status` bằng `UP`, tối đa 40 lần, nghỉ 3 giây giữa lần thử. Mỗi request có timeout 10 giây.
6. Lấy cấu hình Vercel project và deploy Web. Build nhận `VITE_API_URL=${API_URL}/api/v1` tường minh.
7. Smoke test URL Web, sáu mẫu showcase và bảo vệ truy cập chưa đăng nhập. Kết quả ghi GitHub Step Summary kèm commit và URL.

Lệnh Railway dùng chế độ attached, không dùng `--ci` vì tùy chọn đó chỉ theo dõi build. Vercel Hobby dùng một project `pyneath` cho cả hai nhánh. Helper `.github/scripts/deploy-vercel.cjs` nhận GitHub Environment đã kiểm chứng để chọn target.

| GitHub Environment | Lấy cấu hình Vercel | Deploy Vercel |
|---|---|---|
| `staging` | `pull --environment=preview --git-branch=develop` | `deploy --environment=preview`, không có `--prod` |
| `production` | `pull --environment=production` | `deploy --prod` |

Preview thêm metadata `githubDeployment=1`, `githubCommitRef=develop` và commit SHA đã qua CI. Hai môi trường dùng cùng `VERCEL_PROJECT_ID` của `pyneath` và cùng `VERCEL_ORG_ID`. Tên service Railway vẫn riêng theo bảng bên dưới. Không cần tạo project `pyneath-staging` hoặc Custom Environment có trả phí.

Trên Vercel `pyneath`, thêm `VITE_API_URL` vào Preview, giới hạn Git Branch là `develop`, với URL API staging kèm `/api/v1`. Giữ nguyên giá trị Production đang có. CLI cũng truyền URL từ GitHub `API_URL` qua `--build-env`. Sau khi thay đổi biến cần deployment mới để có hiệu lực.

Dùng URL theo nhánh ổn định cho staging, dạng `https://pyneath-git-develop-<scope-slug>.vercel.app`. Scope slug là slug team/account trên Vercel, không phải tên hiển thị hoặc GitHub username. Dùng URL thực tế nếu đã có deployment của nhánh, kiểm tra lại alias trên Dashboard sau lần deploy đầu. URL theo commit thay đổi theo mỗi deployment nên không phù hợp để cấu hình một origin cố định.

Nếu đã sở hữu domain staging riêng, có thể gắn nó với Preview branch `develop`. Không chuyển domain production hiện có. Metadata nhánh trên CLI giúp Vercel gắn deployment vào nhánh đúng. Alias và quyền truy cập thực tế vẫn cần kiểm chứng trong lần deploy được duyệt sau này.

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

Thiết lập Deployment branches cho `staging` chỉ nhận `develop`, `production` chỉ nhận `main` nếu gói GitHub hỗ trợ. Có thể đặt required reviewers cho production nếu khả dụng. Quy tắc này phải được cấu hình trên GitHub, chỉnh YAML không tự tạo hoặc thay đổi chúng.

**Chuẩn bị dịch vụ và dữ liệu**

Railway staging có instance API, Agent, PostgreSQL và vùng lưu trữ chứng từ riêng. Nếu duplicate environment từ production, rà soát lại toàn bộ reference và credentials để staging không dùng database/bucket thật.

Service API (`api-staging` trên staging, `api` trên production) build từ gốc monorepo. Trong Railway, đặt Config File Path thành `apps/api/railway.json` để áp dụng Dockerfile, pre-deploy migration và healthcheck đúng cấu hình. Agent dùng root `services/agent-service` của archive và `railway.json` trong đó. Giữ tên service theo bảng ánh xạ ở trên. Bộ chọn trong workflow lấy từ output đã kiểm chứng của resolver.

API có pre-deploy command `node scripts/migrate.cjs`. Trước lần deploy thực tế phải xác minh `API_DATABASE_URL` của từng environment. Setup này không yêu cầu xóa schema. Đợt chỉnh workflow không chạy migration và không kết nối database từ xa.

Trên Vercel giữ Root Directory ở gốc repo, dùng `vercel.json` hiện có và project `pyneath`. Đợt này không chỉnh Git integration, Production Branch, biến Production hoặc domain production trên Dashboard. Nếu Git integration đang tạo Preview tự động cho `develop`, một lượt push có thể có cả Preview Git và deployment CLI sau CI. Workflow CD vẫn yêu cầu CI đạt. Việc tắt riêng Git auto-deploy cho `develop`, nếu muốn chỉ có một luồng, cần cấu hình riêng và không tắt production chung.

Trên Railway, hai service staging vẫn có thể để không nối Git vì Actions sẽ tải mã lên bằng CLI. Các service production giữ nguyên cấu hình từ xa.

**Lần đưa workflow mới vào sử dụng**

`workflow_run` chỉ kích hoạt CD khi workflow CD tồn tại trên default branch của repository. Bản CI chạy trên `develop` cũng phải chứa các script mới trong `.github/scripts`. Do đó chỉ thêm file trên nhánh tính năng chưa đủ để kích hoạt staging.

Trong đợt hiện tại chỉ sửa và kiểm thử cấu hình, chưa commit/push, chạy Actions hoặc deploy. Khi được phép kích hoạt, chuẩn bị secrets/tài nguyên trước, đưa workflow và script lên default branch cùng `develop`, rồi chạy CI trên commit cần deploy. Lưu ý push vào `main` sau khi cấu hình hoạt động sẽ tự dẫn đến production deployment nếu CI đạt. Nếu cần đưa workflow lên default branch mà chưa phát hành, tạm vô hiệu hóa CD trên GitHub hoặc dùng quy tắc phê duyệt production khả dụng, chỉ bật lại theo kế hoạch phát hành được duyệt.

Sau khi staging được kiểm tra, mở PR `develop` → `main`. CI chạy trên PR, sau merge CI chạy trên commit của `main`, CD mới triển khai production. Chỉ chuyển mã nguồn qua Git, không sao chép dữ liệu staging vào production. Quyền cấu hình/deploy thực tế cần được cấp riêng khi người dùng yêu cầu.

**Kiểm tra cấu hình cục bộ**

Chạy `node --test scripts/cicd-config.test.cjs` hoặc `pnpm test:tooling`. Tests dùng dữ liệu giả và HTTP mock, bao phủ ánh xạ nhánh, SHA, CI thất bại/PR, repository khác, lượt cũ, manual thiếu CI, cấu hình sai và smoke test. Có thể chạy actionlint `1.7.12` trên cả hai workflow để kiểm tra YAML và expressions. Các kiểm tra này không xác nhận token, quyền cloud hoặc deployment thật. Đợt cập nhật Preview/Production này đạt 22/22 tooling tests, actionlint 1.7.12 trên hai workflow và kiểm tra whitespace của Git. Chưa chạy workflow trên GitHub hoặc deploy cloud.

Nguồn tham khảo gồm [GitHub workflow_run](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run), [Railway CLI up](https://docs.railway.com/cli/up) và [Vercel external pipelines](https://vercel.com/docs/git/external-pipelines). Tham khảo thêm [biến Preview theo nhánh](https://vercel.com/docs/environment-variables#preview-environment-variables), [URL theo nhánh](https://vercel.com/docs/deployments/generated-urls) và [Protection Bypass for Automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation).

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
