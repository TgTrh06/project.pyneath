import type { ExpenseStatus } from '@verune/contracts';

export const EXPENSE_STATUS_META: Record<
  ExpenseStatus,
  {
    label: string;
    variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'pending' | 'chestnut';
    dotClass: string;
  }
> = {
  assigned: { label: 'Chờ nộp hóa đơn', variant: 'outline', dotClass: 'bg-muted-foreground' },
  processing: { label: 'Đang trích xuất', variant: 'secondary', dotClass: 'bg-foreground animate-pulse' },
  matched: { label: 'Khớp dữ liệu', variant: 'success', dotClass: 'bg-emerald-500' },
  mismatch: { label: 'Lệch dữ liệu', variant: 'chestnut', dotClass: 'bg-amber-500' },
  proposed: { label: 'Chờ phê duyệt', variant: 'pending', dotClass: 'bg-blue-500' },
  approved: { label: 'Đã phê duyệt', variant: 'success', dotClass: 'bg-emerald-600' },
  rejected: { label: 'Đã từ chối', variant: 'destructive', dotClass: 'bg-rose-500' },
  failed: { label: 'Lỗi trích xuất', variant: 'destructive', dotClass: 'bg-rose-600' },
};
