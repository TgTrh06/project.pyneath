import type {
  ConfirmExpenseUploadInput,
  CreateExpenseInput,
  EditExpenseInvoiceFieldsInput,
  ExpenseDecisionInput,
  ExpenseDetailResponse,
  ExpenseInvoiceRecord,
  ExpenseRecord,
  ExpenseStatus,
  ExtractionJobRecord,
  FeatureFlagsOverride,
  FeatureFlagsResponse,
  NotificationRecord,
  PresignExpenseUploadInput,
  UpdateExpenseInput,
} from '@verune/contracts';
import { apiUrl } from './config';
import { mutation, request } from './transport';

export interface ExpenseVendorOption {
  id: string;
  name: string;
  taxCode: string;
  email: string;
}

export interface PresignUploadResponse {
  mode: 'presigned_put' | 'multipart_fallback';
  storageKey: string;
  uploadUrl: string | null;
  method: 'PUT' | 'POST';
  expiresInSec: number;
}

export const openApiDocsUrl = `${apiUrl.replace(/\/api\/v1\/?$/, '')}/api/docs`;

export const expensesApi = {
  getFeatures: () => request<FeatureFlagsResponse>('/features'),
  updateFeatures: (overrides: FeatureFlagsOverride) =>
    mutation<FeatureFlagsResponse>('/features', 'PATCH', overrides),

  listVendors: () => request<{ vendors: ExpenseVendorOption[] }>('/expenses/vendors'),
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
  propose: (expenseId: string) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/propose`, 'POST'),
  decide: (expenseId: string, input: ExpenseDecisionInput) =>
    mutation<{ expense: ExpenseRecord }>(`/expenses/${encodeURIComponent(expenseId)}/decision`, 'POST', input),

  listNotifications: (limit = 30) =>
    request<{ notifications: NotificationRecord[]; unreadCount: number }>(`/notifications?limit=${limit}`),
  markNotificationRead: (id: string) =>
    mutation<{ ok: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, 'PATCH'),
  markAllNotificationsRead: () =>
    mutation<{ ok: boolean; count: number }>('/notifications/read-all', 'POST'),
  notificationsStreamUrl: () => `${apiUrl}/notifications/stream`,
};

export async function uploadExpenseInvoiceSmart(expenseId: string, file: File) {
  const presign = await expensesApi.presignUpload(expenseId, {
    filename: file.name,
    mimeType: file.type || 'application/octet-stream',
    byteSize: file.size,
  });
  if (presign.mode === 'presigned_put' && presign.uploadUrl) {
    try {
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (putRes.ok) {
        return await expensesApi.confirmUpload(expenseId, {
          storageKey: presign.storageKey,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          byteSize: file.size,
        });
      }
    } catch {
      // Fall back to multipart API upload when browser cannot reach presigned endpoint.
    }
  }
  return expensesApi.uploadMultipart(expenseId, file);
}
