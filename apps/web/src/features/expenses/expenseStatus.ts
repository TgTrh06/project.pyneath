import type { ExpenseStatus } from '@verune/contracts';
import { getLocale, type AppLocale } from '../../shared/i18n';

export type ExpenseStatusBadgeMeta = {
  label: string;
  variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'pending' | 'chestnut';
  dotClass: string;
};

export const EXPENSE_STATUS_META: Record<ExpenseStatus, ExpenseStatusBadgeMeta> = {
  assigned: { label: 'Chờ nộp hóa đơn', variant: 'outline', dotClass: 'bg-muted-foreground' },
  processing: { label: 'Đang trích xuất', variant: 'secondary', dotClass: 'bg-foreground animate-pulse' },
  matched: { label: 'Khớp dữ liệu', variant: 'success', dotClass: 'bg-emerald-500' },
  mismatch: { label: 'Lệch dữ liệu', variant: 'chestnut', dotClass: 'bg-amber-500' },
  proposed: { label: 'Chờ phê duyệt', variant: 'pending', dotClass: 'bg-blue-500' },
  approved: { label: 'Đã phê duyệt', variant: 'success', dotClass: 'bg-emerald-600' },
  rejected: { label: 'Đã từ chối', variant: 'destructive', dotClass: 'bg-rose-500' },
  failed: { label: 'Lỗi trích xuất', variant: 'destructive', dotClass: 'bg-rose-600' },
  cancelled: { label: 'Đã hủy', variant: 'secondary', dotClass: 'bg-muted-foreground' },
};

const EXPENSE_STATUS_EN: Record<ExpenseStatus, string> = {
  assigned: 'Awaiting Invoice',
  processing: 'Extracting OCR',
  matched: 'Matched',
  mismatch: 'Mismatch',
  proposed: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  failed: 'Extraction Failed',
  cancelled: 'Cancelled',
};

export function getExpenseStatusMeta(status: ExpenseStatus, locale?: AppLocale): ExpenseStatusBadgeMeta {
  const active = locale ?? getLocale();
  const base = EXPENSE_STATUS_META[status];
  return active === 'en' ? { ...base, label: EXPENSE_STATUS_EN[status] } : base;
}
