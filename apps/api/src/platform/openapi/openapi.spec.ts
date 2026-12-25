export function buildOpenApiSpec(serverUrl = '') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Verune API — Enterprise Expense & Invoice OCR Platform',
      version: '2.0.0',
      description:
        'Tài liệu OpenAPI 3.1 cho nền tảng quản trị Chi phí & Hóa đơn OCR doanh nghiệp Verune: xác thực phiên, quản trị thành viên & tổ chức, quản lý chi phí/hóa đơn bất đồng bộ, Fraud Shield 5 luật, Nhật ký kiểm toán SHA-256 và thông báo SSE.',
    },
    servers: serverUrl ? [{ url: serverUrl }] : [{ url: '/' }],
    tags: [
      { name: 'Health', description: 'Kiểm tra trạng thái dịch vụ' },
      { name: 'Identity & Organization', description: 'Xác thực, mật khẩu, thông tin doanh nghiệp và phân quyền thành viên' },
      { name: 'Expenses & Invoices', description: 'Quản lý khoản chi phí, tải hóa đơn, trích xuất OCR & phê duyệt' },
      { name: 'Vendors & Fraud Shield', description: 'Quản lý nhà cung cấp và danh sách cảnh báo MST rủi ro' },
      { name: 'Audit Hash Chain', description: 'Nhật ký kiểm toán SHA-256 chống giả mạo' },
      { name: 'Notifications', description: 'Thông báo trong ứng dụng & luồng SSE thời gian thực' },
      { name: 'Demo Sandbox', description: 'Thử nghiệm hóa đơn mẫu XML/PDF/ảnh với OCR & Fraud Shield' },
    ],
    components: {
      securitySchemes: {
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'VERUNE_SESSION' },
      },
      schemas: {
        InvoiceExtractedFields: {
          type: 'object',
          properties: {
            invoiceNumber: { type: 'string', example: '00000101' },
            invoiceSeries: { type: 'string', example: '1C26TVR' },
            issueDate: { type: 'string', example: '2026-12-20' },
            sellerTaxCode: { type: 'string', example: '0312456782' },
            buyerTaxCode: { type: 'string', example: '0101245486' },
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
            code: { type: 'string', example: 'EXP-2026-1001' },
            title: { type: 'string', example: 'Thiết bị văn phòng Q4' },
            description: { type: 'string' },
            currency: { type: 'string', default: 'VND' },
            expectedSubtotalVnd: { type: 'integer', example: 20000000 },
            expectedVatVnd: { type: 'integer', example: 2000000 },
            expectedTotalVnd: { type: 'integer', example: 22000000 },
            dueDate: { type: 'string', nullable: true, example: '2026-12-31' },
          },
        },
        ExpenseDecision: {
          type: 'object',
          required: ['decision'],
          properties: {
            decision: { type: 'string', enum: ['approved', 'rejected'] },
            reason: { type: 'string', example: 'Đã kiểm tra khớp 8 trường và chữ ký số.' },
          },
        },
      },
    },
    paths: {
      '/health/live': {
        get: { tags: ['Health'], summary: 'Liveness probe', responses: { '200': { description: 'OK' } } },
      },
      '/health/ready': {
        get: { tags: ['Health'], summary: 'Readiness probe (PostgreSQL)', responses: { '200': { description: 'UP' } } },
      },
      '/api/v1/auth/session': {
        get: { tags: ['Identity & Organization'], summary: 'Lấy phiên hiện tại và CSRF token', responses: { '200': { description: 'Session state' } } },
      },
      '/api/v1/auth/login': {
        post: { tags: ['Identity & Organization'], summary: 'Đăng nhập tài khoản doanh nghiệp', responses: { '200': { description: 'Authenticated session' } } },
      },
      '/api/v1/auth/logout': {
        post: { tags: ['Identity & Organization'], summary: 'Đăng xuất', responses: { '204': { description: 'Logged out' } } },
      },
      '/api/v1/auth/forgot-password': {
        post: {
          tags: ['Identity & Organization'],
          summary: 'Yêu cầu mã OTP 6 số đặt lại mật khẩu (gửi Email & báo Quan trọng cho Admin)',
          responses: { '200': { description: 'Uniform anti-enumeration confirmation' } },
        },
      },
      '/api/v1/auth/verify-reset-code': {
        post: {
          tags: ['Identity & Organization'],
          summary: 'Xác thực mã OTP 6 số và cấp resetToken ngắn hạn',
          responses: {
            '200': { description: 'OTP verified with one-time resetToken' },
            '400': { description: 'Invalid or expired code with remainingAttempts' },
          },
        },
      },
      '/api/v1/auth/reset-password': {
        post: {
          tags: ['Identity & Organization'],
          summary: 'Đặt lại mật khẩu mới bằng resetToken đã xác thực',
          responses: { '200': { description: 'Password reset and prior sessions revoked' } },
        },
      },
      '/api/v1/auth/change-password': {
        post: {
          tags: ['Identity & Organization'],
          summary: 'Đổi mật khẩu tài khoản hiện tại',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Password updated' } },
        },
      },
      '/api/v1/organization': {
        get: {
          tags: ['Identity & Organization'],
          summary: 'Xem thông tin doanh nghiệp hiện tại',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Organization profile' } },
        },
        patch: {
          tags: ['Identity & Organization'],
          summary: 'Cập nhật tên và MST doanh nghiệp (Admin)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Updated organization' } },
        },
      },
      '/api/v1/admin/users': {
        get: {
          tags: ['Identity & Organization'],
          summary: 'Danh sách tài khoản thành viên (Admin)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Users list' } },
        },
        post: {
          tags: ['Identity & Organization'],
          summary: 'Tạo tài khoản mới và gán vai trò / nhà cung cấp (Admin)',
          security: [{ cookieAuth: [] }],
          responses: { '201': { description: 'User created' } },
        },
      },
      '/api/v1/admin/users/{id}/reset-password': {
        post: {
          tags: ['Identity & Organization'],
          summary: 'Đặt lại mật khẩu tạm thời và thu hồi phiên (Admin)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Password reset' } },
        },
      },
      '/api/v1/expenses/dashboard': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Tổng quan KPI, lịch hoạt động 12 tuần và danh sách cần xử lý',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Dashboard summary' } },
        },
      },
      '/api/v1/expenses/sidebar-counts': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Số đếm việc cần xử lý & thông báo chưa đọc cho Sidebar',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Sidebar badge counts' } },
        },
      },
      '/api/v1/expenses/fraud-alerts': {
        get: {
          tags: ['Vendors & Fraud Shield'],
          summary: 'Tổng hợp toàn bộ cảnh báo Fraud Shield trên các hóa đơn đang hoạt động',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Aggregated fraud alerts' } },
        },
      },
      '/api/v1/expenses/reports/summary': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Báo cáo tổng hợp & bảng kê hóa đơn đầu vào GTGT theo kỳ',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Reports summary' } },
        },
      },
      '/api/v1/expenses/reports/export': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Xuất Excel (.xlsx TT80 PL 01-2/GTGT + MISA AMIS-SME + AP Aging) hoặc CSV (vat_csv, vendor_csv, misa_csv)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'XLSX or CSV download' } },
        },
      },
      '/api/v1/expenses/vendor/portal': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Tổng quan đối tác & lịch sử hóa đơn đa phiên bản cho Nhà cung cấp',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Vendor portal data' } },
        },
      },
      '/api/v1/expenses/vendor/statements/export': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Xuất bảng kê đối soát công nợ CSV cho Nhà cung cấp',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'CSV statement download' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/precheck': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Kiểm tra trước hóa đơn (dry-run OCR & Fraud Shield NĐ123 không lưu nháp)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Precheck OCR & match result' } },
        },
      },
      '/api/v1/expenses/parse-draft': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Trích xuất nhanh XML/PDF/Ảnh để điền tự động biểu mẫu tạo khoản chi (Zero-Typing Intake)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Draft parsed invoice fields and matched vendor' } },
        },
      },
      '/api/v1/expenses/batch-propose': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Đề xuất phê duyệt hàng loạt các khoản chi đã chọn',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Batch propose result with per-item status' } },
        },
      },
      '/api/v1/expenses/batch-approve': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Phê duyệt hàng loạt các khoản chi đủ điều kiện (tuân thủ RBAC, SoD & Fraud Shield)',
          security: [{ cookieAuth: [] }],
          responses: { '200': { description: 'Batch approve result with per-item status' } },
        },
      },
      '/api/v1/expenses': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Danh sách khoản chi phí (RBAC theo vai trò)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'status', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { description: 'Expense list' } },
        },
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Tạo khoản chi phí mới và giao cho nhà cung cấp',
          security: [{ cookieAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ExpenseCreate' } } },
          },
          responses: { '201': { description: 'Created expense' } },
        },
      },
      '/api/v1/expenses/{id}': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Chi tiết khoản chi phí, các phiên bản hóa đơn và lịch sử job OCR',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Expense detail' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/presign': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Tạo Presigned PUT URL để tải hóa đơn trực tiếp lên S3/MinIO',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '201': { description: 'Presigned upload target or multipart fallback' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/confirm': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Xác nhận tệp đã tải lên S3 và đẩy job OCR vào hàng đợi',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '202': { description: 'Extraction job queued' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/upload': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Tải hóa đơn multipart (XML/PDF/JPG/PNG) và đẩy job OCR vào hàng đợi',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '202': { description: 'Extraction job queued' } },
        },
      },
      '/api/v1/expenses/{id}/invoices/{invoiceId}/fields': {
        patch: {
          tags: ['Expenses & Invoices'],
          summary: 'Chỉnh sửa 8 trường hóa đơn và đối chiếu + kiểm tra Fraud Shield lại ngay',
          security: [{ cookieAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'invoiceId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/InvoiceExtractedFields' } } },
          },
          responses: { '200': { description: 'Updated invoice and re-match result' } },
        },
      },
      '/api/v1/expenses/{id}/propose': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Kế toán đề xuất phê duyệt khoản chi phí (kèm ghi chú tùy chọn)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Proposed expense' } },
        },
      },
      '/api/v1/expenses/{id}/request-reupload': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Kế toán hoặc Admin yêu cầu nhà cung cấp nộp lại hóa đơn kèm lý do',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Re-upload requested' } },
        },
      },
      '/api/v1/expenses/{id}/decision': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Admin phê duyệt hoặc từ chối khoản chi phí',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ExpenseDecision' } } },
          },
          responses: { '200': { description: 'Decided expense' } },
        },
      },
      '/api/v1/expenses/{id}/reopen': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Admin mở lại hồ sơ đã phê duyệt nhầm kèm lý do bắt buộc & audit trail',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Expense reopened' } },
        },
      },
      '/api/v1/expenses/{id}/cancel': {
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Admin hủy khoản chi phí chưa phê duyệt kèm lý do bắt buộc',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Expense cancelled' } },
        },
      },
      '/api/v1/expenses/{id}/comments': {
        get: {
          tags: ['Expenses & Invoices'],
          summary: 'Lấy danh sách trao đổi giải trình trên khoản chi phí',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Expense comments' } },
        },
        post: {
          tags: ['Expenses & Invoices'],
          summary: 'Thêm trao đổi giải trình mới (Kế toán ↔ Nhà cung cấp ↔ Admin)',
          security: [{ cookieAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '201': { description: 'Created comment' } },
        },
      },
      '/api/v1/vendors': {
        get: { tags: ['Vendors & Fraud Shield'], summary: 'Danh sách nhà cung cấp', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Vendors' } } },
        post: { tags: ['Vendors & Fraud Shield'], summary: 'Thêm nhà cung cấp mới (Admin)', security: [{ cookieAuth: [] }], responses: { '201': { description: 'Vendor created' } } },
      },
      '/api/v1/watchlist': {
        get: { tags: ['Vendors & Fraud Shield'], summary: 'Danh sách MST rủi ro (Watchlist)', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Watchlist entries' } } },
        post: { tags: ['Vendors & Fraud Shield'], summary: 'Thêm MST rủi ro (Admin)', security: [{ cookieAuth: [] }], responses: { '201': { description: 'Watchlist entry created' } } },
      },
      '/api/v1/audit-events': {
        get: { tags: ['Audit Hash Chain'], summary: 'Danh sách nhật ký kiểm toán SHA-256 (Admin)', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Audit events' } } },
      },
      '/api/v1/audit-events/verify': {
        post: { tags: ['Audit Hash Chain'], summary: 'Xác minh tính toàn vẹn chuỗi băm SHA-256 (Admin)', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Verification result' } } },
      },
      '/api/v1/audit-events/export': {
        get: { tags: ['Audit Hash Chain'], summary: 'Xuất nhật ký kiểm toán CSV/JSON (Admin)', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Exported file' } } },
      },
      '/api/v1/notifications': {
        get: { tags: ['Notifications'], summary: 'Danh sách thông báo của người dùng', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Notifications' } } },
      },
      '/api/v1/notifications/stream': {
        get: { tags: ['Notifications'], summary: 'Luồng SSE thông báo thời gian thực', security: [{ cookieAuth: [] }], responses: { '200': { description: 'text/event-stream' } } },
      },
      '/api/v1/demo/sandbox': {
        post: {
          tags: ['Demo Sandbox'],
          summary: 'Khởi tạo không gian sandbox cô lập kèm 3 tài khoản (Admin/Kế toán/NCC) và dữ liệu mẫu',
          responses: { '201': { description: 'Sandbox organization credentials' }, '429': { description: 'Rate limited' } },
        },
      },
      '/api/v1/demo/samples': {
        get: { tags: ['Demo Sandbox'], summary: 'Danh sách 4 hóa đơn mẫu để thử nghiệm OCR & Fraud Shield', responses: { '200': { description: 'Demo samples' } } },
      },
      '/api/v1/demo/samples/{sampleId}/evaluate': {
        post: {
          tags: ['Demo Sandbox'],
          summary: 'Chạy thử trích xuất OCR, đối chiếu 8 trường & Fraud Shield trên hóa đơn mẫu',
          parameters: [{ name: 'sampleId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Evaluation result' } },
        },
      },
      '/api/v1/demo/evaluate-upload': {
        post: {
          tags: ['Demo Sandbox'],
          summary: 'Tải lên hóa đơn XML/PDF/Ảnh thực tế để kiểm tra tạm thời OCR NĐ123 & Fraud Shield 5 luật (không lưu trữ)',
          responses: { '200': { description: 'Ephemeral uploaded invoice evaluation result' } },
        },
      },
    },
  };
}

export function renderOpenApiHtml(specUrl: string): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Verune API — OpenAPI 3.1</title>
  <style>
    :root { color-scheme: light; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #fafafa; color: #0a0a0a; line-height: 1.5; }
    main { max-width: 960px; margin: 0 auto; padding: 32px 20px 64px; }
    header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; border-bottom: 1px solid #e5e5e5; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 20px; font-weight: 600; }
    a { color: #171717; font-size: 13px; }
    .group { margin-bottom: 24px; }
    .group h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #737373; margin: 0 0 10px; }
    .card { background: #fff; border: 1px solid #e5e5e5; border-radius: 10px; overflow: hidden; }
    .row { display: flex; gap: 12px; align-items: baseline; padding: 10px 14px; border-top: 1px solid #f0f0f0; font-size: 13px; }
    .row:first-child { border-top: 0; }
    .method { font-family: ui-monospace, monospace; font-weight: 600; font-size: 11px; padding: 2px 7px; border-radius: 5px; background: #f5f5f5; border: 1px solid #e5e5e5; min-width: 54px; text-align: center; }
    .path { font-family: ui-monospace, monospace; font-weight: 500; }
    .summary { color: #525252; margin-left: auto; text-align: right; }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Verune Enterprise API (OpenAPI 3.1)</h1>
        <div style="font-size:13px;color:#737373;margin-top:4px">Expense &amp; Invoice OCR, Fraud Shield, SHA-256 Audit Hash Chain</div>
      </div>
      <a href="${specUrl}">Tải JSON Spec (${specUrl})</a>
    </header>
    <div id="root">Đang tải danh sách endpoint...</div>
  </main>
  <script>
    fetch(${JSON.stringify(specUrl)}).then(r => r.json()).then(spec => {
      const groups = new Map();
      for (const [path, methods] of Object.entries(spec.paths || {})) {
        for (const [method, op] of Object.entries(methods)) {
          const tag = (op.tags && op.tags[0]) || 'General';
          if (!groups.has(tag)) groups.set(tag, []);
          groups.get(tag).push({ method: method.toUpperCase(), path, summary: op.summary || '' });
        }
      }
      const root = document.getElementById('root');
      root.innerHTML = '';
      for (const [tag, items] of groups.entries()) {
        const sec = document.createElement('section');
        sec.className = 'group';
        sec.innerHTML = '<h2>' + tag + '</h2>';
        const card = document.createElement('div');
        card.className = 'card';
        for (const item of items) {
          const row = document.createElement('div');
          row.className = 'row';
          row.innerHTML = '<span class="method">' + item.method + '</span><span class="path">' + item.path + '</span><span class="summary">' + item.summary + '</span>';
          card.appendChild(row);
        }
        sec.appendChild(card);
        root.appendChild(sec);
      }
    }).catch(() => { document.getElementById('root').textContent = 'Không thể tải OpenAPI JSON.'; });
  </script>
</body>
</html>`;
}
