import type { AccountRole, FraudFlag } from '@verune/contracts';

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return vndFormatter.format(amount);
}

export function formatCompactVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  if (Math.abs(amount) >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2)} tỷ đ`;
  }
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)} tr đ`;
  }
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

export function formatDateVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ROLE_LABELS: Record<AccountRole, string> = {
  admin: 'Quản trị viên',
  accountant: 'Kế toán',
  vendor: 'Nhà cung cấp',
};

export const USER_STATUS_LABELS: Record<'active' | 'disabled', string> = {
  active: 'Hoạt động',
  disabled: 'Đã khóa',
};

export const FRAUD_SEVERITY_META: Record<
  FraudFlag['severity'],
  { label: string; className: string }
> = {
  low: { label: 'Thấp', className: 'bg-muted text-muted-foreground border-border' },
  medium: { label: 'Trung bình', className: 'bg-amber-soft text-amber border-amber/20' },
  high: { label: 'Cao', className: 'bg-rose-soft text-rose border-rose/25' },
  critical: { label: 'Nghiêm trọng', className: 'bg-rose-soft text-rose border-rose/40 font-semibold' },
};
