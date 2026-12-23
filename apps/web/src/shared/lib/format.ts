import type { BundleStatus, FraudCode, OverallMatchStatus, RiskLevel } from '@pyneath/contracts';

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return vndFormatter.format(amount);
}

export function formatPct(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—';
  return `${Math.round(ratio * 1000) / 10}%`;
}

export function formatDateTimeVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const BUNDLE_STATUS_META: Record<
  BundleStatus,
  { label: string; variant: 'pending' | 'default' | 'secondary' | 'outline' | 'chestnut' | 'success' | 'destructive' }
> = {
  uploaded: { label: 'Đã tải lên', variant: 'secondary' },
  processing: { label: 'Đang trích xuất', variant: 'outline' },
  needs_review: { label: 'Cần rà soát OCR', variant: 'chestnut' },
  discrepancy: { label: 'Lệch đối chiếu 3 chiều', variant: 'chestnut' },
  fraud_flagged: { label: 'Cảnh báo gian lận', variant: 'destructive' },
  proposed_approval: { label: 'Chờ phê duyệt', variant: 'pending' },
  approved: { label: 'Đã phê duyệt', variant: 'success' },
  rejected: { label: 'Đã từ chối', variant: 'destructive' },
  overridden: { label: 'Đã duyệt ngoại lệ', variant: 'chestnut' },
};

export const RISK_LEVEL_META: Record<
  RiskLevel,
  { label: string; variant: 'secondary' | 'chestnut' | 'destructive' }
> = {
  low: { label: 'Rủi ro thấp', variant: 'secondary' },
  medium: { label: 'Trung bình', variant: 'chestnut' },
  high: { label: 'Cao', variant: 'destructive' },
  critical: { label: 'Nghiêm trọng', variant: 'destructive' },
};

export const MATCH_STATUS_META: Record<
  OverallMatchStatus,
  { label: string; variant: 'success' | 'chestnut' | 'destructive' }
> = {
  matched: { label: 'Khớp hoàn hảo', variant: 'success' },
  tolerance_pass: { label: 'Đạt ngưỡng dung sai', variant: 'success' },
  mismatch: { label: 'Lệch đối chiếu', variant: 'chestnut' },
  fraud_blocked: { label: 'Chặn bởi Lá chắn Gian lận', variant: 'destructive' },
};

export const FRAUD_CODE_LABELS: Record<FraudCode, string> = {
  XML_PDF_TAMPER: 'Sai lệch XML ↔ PDF (Tamper)',
  DUPLICATE_INVOICE: 'Trùng lặp hóa đơn',
  MST_CHECKSUM_INVALID: 'Mã số thuế sai checksum',
  MST_WATCHLIST_HIT: 'MST thuộc danh sách cảnh báo',
  BANK_ACCOUNT_CHANGED: 'Tài khoản ngân hàng chưa xác minh / BEC',
  VAT_FORMULA_MISMATCH: 'Sai công thức tính thuế GTGT',
  MISSING_DIGITAL_SIGNATURE: 'Thiếu chữ ký số <DSCKS>',
};

export const SEMANTIC_STATUS_LABELS: Record<'matched' | 'partial' | 'unmatched', string> = {
  matched: 'Khớp',
  partial: 'Khớp một phần',
  unmatched: 'Chưa khớp',
};

export const CLARIFICATION_STATUS_LABELS: Record<'open' | 'vendor_replied' | 'resolved', string> = {
  open: 'Đang mở',
  vendor_replied: 'NCC đã phản hồi',
  resolved: 'Đã giải quyết',
};

export const ROLE_LABELS: Record<string, string> = {
  admin: 'Quản trị viên (Checker)',
  accountant: 'Kế toán (Maker)',
  vendor: 'Nhà cung cấp',
};

export const USER_STATUS_LABELS: Record<'active' | 'disabled', string> = {
  active: 'Hoạt động',
  disabled: 'Đã khóa',
};

/** Public workflow wording keeps internal risk conclusions in the company workspace. */
export function vendorStatusLabel(status: keyof typeof BUNDLE_STATUS_META): string {
  return status === 'fraud_flagged' ? 'Đang xác minh thông tin' : status === 'proposed_approval' ? 'Đang chờ doanh nghiệp' : BUNDLE_STATUS_META[status].label;
}
