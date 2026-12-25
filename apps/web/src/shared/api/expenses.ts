import type {
  AuditEventRecord,
  BatchExpenseActionInput,
  BatchExpenseActionResult,
  CancelExpenseInput,
  ChainVerifyResult,
  ConfirmExpenseUploadInput,
  CreateExpenseCommentInput,
  CreateExpenseInput,
  CreateVendorInput,
  CreateWatchlistInput,
  DashboardSummary,
  DemoAccountDescriptor,
  DemoEvaluateResponse,
  DemoSampleDescriptor,
  DemoSandboxResponse,
  EditExpenseInvoiceFieldsInput,
  ExpenseCommentRecord,
  ExpenseDecisionInput,
  ExpenseDetailResponse,
  ExpenseInvoiceRecord,
  ExpenseRecord,
  ExpenseStatus,
  ExtractionJobRecord,
  FraudAlertsResponse,
  InvoicePrecheckResponse,
  NotificationRecord,
  ParseExpenseDraftResponse,
  PresignExpenseUploadInput,
  ProposeExpenseInput,
  ReopenExpenseInput,
  ReportsSummaryResponse,
  RequestReuploadInput,
  SidebarCountsResponse,
  UpdateExpenseInput,
  UpdateVendorInput,
  VendorPortalResponse,
  VendorRecord,
  WatchlistEntry,
} from '@verune/contracts';
import { apiUrl } from './config';
import { downloadArrayBuffer, downloadText, mutation, request } from './transport';

export interface PresignUploadResponse {
  mode: 'presigned_put' | 'multipart_fallback';
  storageKey: string;
  uploadUrl: string | null;
  method: 'PUT' | 'POST';
  expiresInSec: number;
}

export const openApiDocsUrl = `${apiUrl.replace(/\/api\/v1\/?$/, '')}/api/docs`;

export const expensesApi = {
  getDashboard: () => request<DashboardSummary>('/expenses/dashboard'),
  getSidebarCounts: () => request<SidebarCountsResponse>('/expenses/sidebar-counts'),
  listFraudAlerts: () => request<FraudAlertsResponse>('/expenses/fraud-alerts'),
  getReportsSummary: (range?: { from?: string; to?: string }) => {
    const params = new URLSearchParams();
    if (range?.from) params.set('from', range.from);
    if (range?.to) params.set('to', range.to);
    const qs = params.toString();
    return request<ReportsSummaryResponse>(qs ? `/expenses/reports/summary?${qs}` : '/expenses/reports/summary');
  },
  reportsExportUrl: (
    format: 'xlsx' | 'vat_csv' | 'vendor_csv' | 'misa_csv',
    range?: { from?: string; to?: string },
  ) => {
    const params = new URLSearchParams({ format });
    if (range?.from) params.set('from', range.from);
    if (range?.to) params.set('to', range.to);
    return `${apiUrl}/expenses/reports/export?${params.toString()}`;
  },
  getVendorPortal: () => request<VendorPortalResponse>('/expenses/vendor/portal'),
  vendorStatementsExportUrl: () => `${apiUrl}/expenses/vendor/statements/export`,
  precheckInvoice: (expenseId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<InvoicePrecheckResponse>(
      `/expenses/${encodeURIComponent(expenseId)}/invoices/precheck`,
      { method: 'POST', body: form },
    );
  },
  parseExpenseDraft: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<ParseExpenseDraftResponse>('/expenses/parse-draft', {
      method: 'POST',
      body: form,
    });
  },

  listVendors: () => request<{ vendors: VendorRecord[] }>('/vendors'),
  createVendor: (input: CreateVendorInput) =>
    mutation<{ vendor: VendorRecord }>('/vendors', 'POST', input),
  updateVendor: (id: string, input: UpdateVendorInput) =>
    mutation<{ vendor: VendorRecord }>(`/vendors/${encodeURIComponent(id)}`, 'PATCH', input),

  listWatchlist: () => request<{ entries: WatchlistEntry[] }>('/watchlist'),
  createWatchlist: (input: CreateWatchlistInput) =>
    mutation<{ entry: WatchlistEntry }>('/watchlist', 'POST', input),
  deleteWatchlist: (id: string) =>
    mutation<{ ok: boolean }>(`/watchlist/${encodeURIComponent(id)}`, 'DELETE'),

  listAuditEvents: (limit = 100, offset = 0) =>
    request<{ events: AuditEventRecord[]; total?: number; hasMore?: boolean }>(
      `/audit-events?limit=${limit}&offset=${offset}`,
    ),
  verifyAuditChain: () => mutation<ChainVerifyResult>('/audit-events/verify', 'POST'),
  auditExportUrl: (format: 'csv' | 'json') => `${apiUrl}/audit-events/export?format=${format}`,

  listExpenses: (status?: ExpenseStatus) =>
    request<{ expenses: ExpenseRecord[] }>(status ? `/expenses?status=${encodeURIComponent(status)}` : '/expenses'),
  getExpenseDetail: (id: string) => request<ExpenseDetailResponse>(`/expenses/${encodeURIComponent(id)}`),
  createExpense: (input: CreateExpenseInput) =>
    mutation<{ expense: ExpenseRecord }>('/expenses', 'POST', input),
  updateExpense: (id: string, input: UpdateExpenseInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(id)}`, 'PATCH', input),

  presignUpload: (expenseId: string, input: PresignExpenseUploadInput) =>
    mutation<PresignUploadResponse>(`/expenses/${encodeURIComponent(expenseId)}/invoices/presign`, 'POST', input),
  confirmUpload: (expenseId: string, input: ConfirmExpenseUploadInput) =>
    mutation<{ invoice: ExpenseInvoiceRecord; job: ExtractionJobRecord }>(
      `/expenses/${encodeURIComponent(expenseId)}/invoices/confirm`,
      'POST',
      input,
    ),
  uploadMultipart: (expenseId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ invoice: ExpenseInvoiceRecord; job: ExtractionJobRecord }>(
      `/expenses/${encodeURIComponent(expenseId)}/invoices/upload`,
      { method: 'POST', body: form },
    );
  },

  invoiceFileUrl: (expenseId: string, invoiceId: string) =>
    `${apiUrl}/expenses/${encodeURIComponent(expenseId)}/invoices/${encodeURIComponent(invoiceId)}/file`,
  fetchInvoiceText: (expenseId: string, invoiceId: string) =>
    downloadText(`/expenses/${encodeURIComponent(expenseId)}/invoices/${encodeURIComponent(invoiceId)}/file`),
  fetchInvoiceBuffer: (expenseId: string, invoiceId: string) =>
    downloadArrayBuffer(`/expenses/${encodeURIComponent(expenseId)}/invoices/${encodeURIComponent(invoiceId)}/file`),

  editFields: (expenseId: string, invoiceId: string, edits: EditExpenseInvoiceFieldsInput) =>
    mutation<{ expense: ExpenseRecord; invoice: ExpenseInvoiceRecord }>(
      `/expenses/${encodeURIComponent(expenseId)}/invoices/${encodeURIComponent(invoiceId)}/fields`,
      'PATCH',
      edits,
    ),
  retryJob: (expenseId: string, jobId: string) =>
    mutation<{ job: ExtractionJobRecord }>(
      `/expenses/${encodeURIComponent(expenseId)}/jobs/${encodeURIComponent(jobId)}/retry`,
      'POST',
    ),
  propose: (expenseId: string, input?: ProposeExpenseInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/propose`, 'POST', input),
  batchPropose: (input: BatchExpenseActionInput) =>
    mutation<BatchExpenseActionResult>('/expenses/batch-propose', 'POST', input),
  batchApprove: (input: BatchExpenseActionInput) =>
    mutation<BatchExpenseActionResult>('/expenses/batch-approve', 'POST', input),
  requestReupload: (expenseId: string, input: RequestReuploadInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/request-reupload`, 'POST', input),
  decide: (expenseId: string, input: ExpenseDecisionInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/decision`, 'POST', input),
  reopen: (expenseId: string, input: ReopenExpenseInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/reopen`, 'POST', input),
  cancel: (expenseId: string, input: CancelExpenseInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/cancel`, 'POST', input),
  listComments: (expenseId: string) =>
    request<{ comments: ExpenseCommentRecord[] }>(`/expenses/${encodeURIComponent(expenseId)}/comments`),
  addComment: (expenseId: string, input: CreateExpenseCommentInput) =>
    mutation<{ comment: ExpenseCommentRecord }>(`/expenses/${encodeURIComponent(expenseId)}/comments`, 'POST', input),

  listNotifications: (limit = 30) =>
    request<{ notifications: NotificationRecord[]; unreadCount: number }>(`/notifications?limit=${limit}`),
  markNotificationRead: (id: string) =>
    mutation<{ ok: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, 'PATCH'),
  markAllNotificationsRead: () =>
    mutation<{ ok: boolean; count: number }>('/notifications/read-all', 'POST'),
  notificationsStreamUrl: () => `${apiUrl}/notifications/stream`,

  getDemoConfig: () => request<{ demoMode: boolean; accounts: DemoAccountDescriptor[] }>('/demo/config'),
  createDemoSandbox: () => request<DemoSandboxResponse>('/demo/sandbox', { method: 'POST' }),
  listDemoSamples: () => request<{ samples: DemoSampleDescriptor[] }>('/demo/samples'),
  downloadDemoSampleUrl: (sampleId: string) => `${apiUrl}/demo/samples/${encodeURIComponent(sampleId)}/download`,
  evaluateDemoSample: (sampleId: string) =>
    request<DemoEvaluateResponse>(`/demo/samples/${encodeURIComponent(sampleId)}/evaluate`, { method: 'POST' }),
  evaluateDemoUpload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<DemoEvaluateResponse>('/demo/evaluate-upload', {
      method: 'POST',
      body: form,
    });
  },
};

const INVOICE_EXT_MIME_MAP: Record<string, string> = {
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

export function inferInvoiceMimeType(file: { name: string; type?: string }): string {
  const raw = (file.type ?? '').split(';', 1)[0].trim().toLowerCase();
  if (raw && raw !== 'application/octet-stream') return raw === 'image/jpg' ? 'image/jpeg' : raw;
  const lower = file.name.trim().toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot >= 0) {
    const ext = lower.slice(dot);
    if (ext in INVOICE_EXT_MIME_MAP) return INVOICE_EXT_MIME_MAP[ext];
  }
  return raw || 'application/octet-stream';
}

export async function computeFileSha256Hex(file: File): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest !== 'function') return '';
  try {
    const buffer = await file.arrayBuffer();
    const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

export async function uploadExpenseInvoiceSmart(expenseId: string, file: File) {
  const mimeType = inferInvoiceMimeType(file);
  let presign: PresignUploadResponse | null = null;
  try {
    presign = await expensesApi.presignUpload(expenseId, {
      filename: file.name,
      mimeType,
      byteSize: file.size,
    });
  } catch {
    return expensesApi.uploadMultipart(expenseId, file);
  }
  if (presign.mode === 'presigned_put' && presign.uploadUrl) {
    try {
      const sha256 = await computeFileSha256Hex(file);
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
      if (putRes.ok) {
        return await expensesApi.confirmUpload(expenseId, {
          storageKey: presign.storageKey,
          filename: file.name,
          mimeType,
          byteSize: file.size,
          ...(sha256 ? { sha256 } : {}),
        });
      }
    } catch {
      // Fall back to multipart API upload when browser cannot reach presigned endpoint.
    }
  }
  return expensesApi.uploadMultipart(expenseId, file);
}
