export function buildOpenApiSpec(serverUrl = '') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Verune API — Vendor Invoice OCR & Reconciliation Platform',
      version: '1.0.0',
      description:
        'Tài liệu OpenAPI 3.1 cho nền tảng Verune gồm Lõi OJT (Expenses, Upload Presigned/Multipart, Async Extraction Queue, Match 8 trường, Notifications SSE) và Lớp Nâng cao tùy chọn (Fraud Shield, Audit SHA-256, Đối chiếu 3 chiều PO/GRN).',
    },
    servers: serverUrl ? [{ url: serverUrl }] : [{ url: '/' }],
    tags: [
      { name: 'Health', description: 'Kiểm tra trạng thái dịch vụ' },
      { name: 'Features', description: 'Cấu hình Feature Flags (core ↔ full)' },
      { name: 'Expenses (OJT Core)', description: 'Quản lý chi phí vendor, tải hóa đơn, hàng đợi OCR & đối chiếu' },
      { name: 'Notifications', description: 'Thông báo trong ứng dụng & luồng SSE thời gian thực' },
      { name: 'Identity', description: 'Xác thực & phiên làm việc' },
      { name: 'Reconciliation (Advanced)', description: 'Phân hệ nâng cao PO/GRN 3 chiều, Fraud Shield & Audit SHA-256' },
    ],
    components: {
      securitySchemes: {
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'VERUNE_SESSION' },
      },
      schemas: {
        OjtExtractedFields: {
          type: 'object',
          properties: {
            invoiceNumber: { type: 'string', example: '00000088' },
            invoiceSeries: { type: 'string', example: '1C26TVR' },
            issueDate: { type: 'string', example: '2026-12-24' },
            sellerTaxCode: { type: 'string', example: '0312456782' },
            buyerTaxCode: { type: 'string', example: '0101234567' },
            subtotalVnd: { type: 'integer', example: 20000000 },
            vatAmountVnd: { type: 'integer', example: 2000000 },
            totalVnd: { type: 'integer', example: 22000000 },
          },
        },
        ExpenseCreate: {
          type: 'object',
          required: ['vendorId', 'title', 'expectedSubtotalVnd'],
          properties: {
            vendorId: { type: 'string', format: 'uuid' },
            code: { type: 'string', example: 'EXP-2026-0001' },
            title: { type: 'string', example: 'Chi phí văn phòng phẩm Q4' },
            description: { type: 'string' },
            currency: { type: 'string', default: 'VND' },
            expectedSubtotalVnd: { type: 'integer', example: 20000000 },
            expectedVatVnd: { type: 'integer', example: 2000000 },
            expectedTotalVnd: { type: 'integer', example: 22000000 },
            dueDate: { type: 'string', nullable: true, example: '2026-12-30' },
          },
        },
        FeatureFlagsOverride: {
          type: 'object',
          properties: {
            fraudShield: { type: 'boolean' },
            auditHashChain: { type: 'boolean' },
            threeWayAdvanced: { type: 'boolean' },
            demoShowcase: { type: 'boolean' },
          },
        },
      },
    },
    paths: {
      '/health/live': {
        get: { tags: ['Health'], summary: 'Liveness probe', responses: { '200': { description: 'OK' } } },
      },
      '/health/ready': {
        get: { tags: ['Health'], summary: 'Readiness probe (DB)', responses: { '200': { description: 'Ready' }, '503': { description: 'DB unavailable' } } },
      },
      '/api/v1/features': {
        get: {
          tags: ['Features'],
          summary: 'Lấy trạng thái Feature Flags hiện hành',
          responses: { '200': { description: 'FeatureFlagsResponse' } },
        },
        patch: {
          tags: ['Features'],
          summary: 'Admin cập nhật bật/tắt Feature Flags theo tổ chức',
          security: [{ cookieAuth: [] }],
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/FeatureFlagsOverride' } } } },
          responses: { '200': { description: 'Updated flags' }, '403': { description: 'Forbidden (Admin only)' } },
        },
      },
      '/api/v1/expenses': {
        get: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Danh sách khoản chi phí (Admin/Accountant xem toàn bộ; Vendor chỉ xem khoản được giao)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Danh sách expenses' } },
        },
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Tạo khoản chi phí mới và giao cho Vendor (Admin/Accountant)',
          security: [{ cookieAuth: [] }],
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/ExpenseCreate' } } } },
          responses: { '201': { description: 'Created expense' }, '403': { description: 'Forbidden' } },
        },
      },
      '/api/v1/expenses/{id}': {
        get: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Chi tiết khoản chi phí, hóa đơn các phiên bản (v1/v2...) & lịch sử extraction jobs',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Expense detail' }, '404': { description: 'Not found' } },
        },
        patch: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Cập nhật thông tin dự kiến khoản chi phí (chưa duyệt)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Updated' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/presign': {
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Cấp Presigned PUT URL lên MinIO/S3 (hoặc báo fallback multipart)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Presigned URL metadata' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/confirm': {
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Xác nhận tệp đã upload lên MinIO/S3 & đưa job trích xuất vào hàng đợi (HTTP 202)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '202': { description: 'Extraction job queued' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/upload': {
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Fallback multipart upload hóa đơn (XML/PDF/JPG/PNG) & xếp hàng trích xuất bất đồng bộ (HTTP 202)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '202': { description: 'Extraction job queued' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/{invoiceId}/file': {
        get: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Tải / xem trước tệp hóa đơn gốc',
          security: [{ cookieAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'invoiceId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          responses: { '200': { description: 'Binary file stream' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/{invoiceId}/fields': {
        patch: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Admin/Accountant sửa kết quả 8 trường trích xuất và đối chiếu lại',
          security: [{ cookieAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'invoiceId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/OjtExtractedFields' } } } },
          responses: { '200': { description: 'Re-matched invoice' } },
        },
      },
      '/api/v1/expenses/{id}/jobs/{jobId}/retry': {
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Thử lại thủ công job trích xuất bị lỗi',
          security: [{ cookieAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'jobId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          responses: { '202': { description: 'Re-queued job' } },
        },
      },
      '/api/v1/expenses/{id}/propose': {
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Accountant đề xuất Admin phê duyệt chi phí',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Proposed' } },
        },
      },
      '/api/v1/expenses/{id}/decision': {
        post: {
          tags: ['Expenses (OJT Core)'],
          summary: 'Admin phê duyệt hoặc từ chối chi phí & gửi thông báo cho Vendor',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Decision recorded' } },
        },
      },
      '/api/v1/notifications': {
        get: {
          tags: ['Notifications'],
          summary: 'Danh sách thông báo của người dùng hiện tại + số chưa đọc',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Notifications list' } },
        },
      },
      '/api/v1/notifications/stream': {
        get: {
          tags: ['Notifications'],
          summary: 'Luồng SSE thông báo thời gian thực',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'text/event-stream' } },
        },
      },
      '/api/v1/notifications/{id}/read': {
        patch: {
          tags: ['Notifications'],
          summary: 'Đánh dấu 1 thông báo đã đọc',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Marked read' } },
        },
      },
      '/api/v1/notifications/read-all': {
        post: {
          tags: ['Notifications'],
          summary: 'Đánh dấu tất cả thông báo đã đọc',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'All marked read' } },
        },
      },
      '/api/v1/reconciliation/bundles': {
        get: {
          tags: ['Reconciliation (Advanced)'],
          summary: 'Danh sách hồ sơ đối chiếu 3 chiều PO/GRN (bật bởi flag threeWayAdvanced)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Bundles list' } },
        },
      },
      '/api/v1/reconciliation/audit-events': {
        get: {
          tags: ['Reconciliation (Advanced)'],
          summary: 'Nhật ký kiểm toán chuỗi băm SHA-256 (bật bởi flag auditHashChain)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Audit chain events' } },
        },
      },
    },
  };
}

export function renderOpenApiHtml(specJsonUrl = '/api/docs-json'): string {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Verune API — OpenAPI Docs</title>
<style>
  :root { color-scheme: light dark; --bg:#f8fafc; --card:#ffffff; --fg:#0f172a; --muted:#475569; --border:#e2e8f0; --accent:#1e3a8a; --get:#0369a1; --post:#15803d; --patch:#b45309; --del:#b91c1c; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0f172a; --card:#1e293b; --fg:#f8fafc; --muted:#94a3b8; --border:#334155; --accent:#60a5fa; } }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background:var(--bg); color:var(--fg); line-height:1.5; }
  header { background:#0f172a; color:#fff; padding:20px 28px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
  header h1 { margin:0; font-size:20px; }
  header a { color:#facc15; text-decoration:none; font-size:13px; border:1px solid #facc15; padding:6px 12px; border-radius:6px; }
  main { max-width:1080px; margin:24px auto; padding:0 20px 60px; }
  .tag { margin-top:28px; }
  .tag h2 { font-size:16px; border-bottom:2px solid var(--border); padding-bottom:6px; margin-bottom:12px; }
  .ep { background:var(--card); border:1px solid var(--border); border-radius:10px; margin-bottom:10px; overflow:hidden; }
  .ep summary { cursor:pointer; padding:12px 16px; display:flex; align-items:center; gap:12px; list-style:none; }
  .method { font-size:11px; font-weight:700; color:#fff; padding:3px 8px; border-radius:5px; text-transform:uppercase; min-width:58px; text-align:center; }
  .m-get { background:var(--get); } .m-post { background:var(--post); } .m-patch { background:var(--patch); } .m-delete { background:var(--del); }
  .path { font-family: ui-monospace, SFMono-Regular, monospace; font-size:13px; font-weight:600; }
  .sum { color:var(--muted); font-size:13px; margin-left:auto; }
  .body { padding:0 16px 14px; font-size:13px; border-top:1px dashed var(--border); }
  pre { background:#0f172a; color:#e2e8f0; padding:10px 12px; border-radius:8px; overflow:auto; font-size:12px; }
  .meta { color:var(--muted); font-size:13px; margin-bottom:18px; }
</style>
</head>
<body>
<header>
  <div>
    <h1>Verune API — OpenAPI 3.1 Explorer</h1>
    <div style="font-size:12px;color:#cbd5e1">Vendor Invoice OCR (Lõi OJT) &amp; Nâng cao tùy chọn</div>
  </div>
  <a href="${specJsonUrl}" target="_blank" rel="noreferrer">Tải openapi.json</a>
</header>
<main>
  <p class="meta" id="meta">Đang tải đặc tả OpenAPI...</p>
  <div id="content"></div>
</main>
<script>
fetch(${JSON.stringify(specJsonUrl)}).then(r => r.json()).then(spec => {
  document.getElementById('meta').textContent = spec.info.title + ' · v' + spec.info.version + ' — ' + spec.info.description;
  const groups = {};
  for (const [path, ops] of Object.entries(spec.paths || {})) {
    for (const [method, op] of Object.entries(ops)) {
      const tag = (op.tags && op.tags[0]) || 'General';
      (groups[tag] ||= []).push({ method, path, op });
    }
  }
  const container = document.getElementById('content');
  for (const [tag, items] of Object.entries(groups)) {
    const sec = document.createElement('section'); sec.className = 'tag';
    sec.innerHTML = '<h2>' + tag + '</h2>';
    for (const it of items) {
      const d = document.createElement('details'); d.className = 'ep';
      const detail = JSON.stringify({ parameters: it.op.parameters, requestBody: it.op.requestBody, responses: it.op.responses }, null, 2);
      d.innerHTML = '<summary><span class="method m-' + it.method + '">' + it.method + '</span><span class="path">' + it.path + '</span><span class="sum">' + (it.op.summary || '') + '</span></summary><div class="body"><pre>' + detail.replace(/</g,'&lt;') + '</pre></div>';
      sec.appendChild(d);
    }
    container.appendChild(sec);
  }
}).catch(err => {
  document.getElementById('meta').textContent = 'Không thể tải đặc tả OpenAPI: ' + err;
});
</script>
</body>
</html>`;
}
