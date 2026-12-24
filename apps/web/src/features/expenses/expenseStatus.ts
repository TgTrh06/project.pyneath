import type { ExpenseStatus } from '@verune/contracts';

export const EXPENSE_STATUS_META: Record<
  ExpenseStatus,
  { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  assigned: { label: 'Chờ nộp hóa đơn', variant: 'outline' },
  processing: { label: 'Đang trích xuất', variant: 'secondary' },
  matched: { label: 'Khớp dữ liệu', variant: 'default' },
  mismatch: { label: 'Lệch dữ liệu', variant: 'destructive' },
  proposed: { label: 'Đã đề xuất duyệt', variant: 'secondary' },
  approved: { label: 'Đã phê duyệt', variant: 'default' },
  rejected: { label: 'Đã từ chối', variant: 'destructive' },
  failed: { label: 'Lỗi trích xuất', variant: 'destructive' },
};
