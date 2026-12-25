import type { AccountRole, FraudFlag } from '@verune/contracts';
import { getLocale, type AppLocale } from '../i18n';

const vndFormatterVi = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const vndIntegerEn = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

const decimalVi1 = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const decimalVi2 = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const decimalEn1 = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const decimalEn2 = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatVnd(amount: number | null | undefined, locale?: AppLocale): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const active = locale ?? getLocale();
  if (active === 'en') {
    return `${vndIntegerEn.format(Math.round(amount))} ₫`;
  }
  return vndFormatterVi.format(amount);
}

export function formatCompactVnd(amount: number | null | undefined, locale?: AppLocale): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const active = locale ?? getLocale();
  if (Math.abs(amount) >= 1_000_000_000) {
    const val = amount / 1_000_000_000;
    return active === 'en' ? `${decimalEn2.format(val)}B ₫` : `${decimalVi2.format(val)} tỷ ₫`;
  }
  if (Math.abs(amount) >= 1_000_000) {
    const val = amount / 1_000_000;
    return active === 'en' ? `${decimalEn1.format(val)}M ₫` : `${decimalVi1.format(val)} tr ₫`;
  }
  return formatVnd(amount, active);
}

export function formatPct(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—';
  return `${Math.round(ratio * 1000) / 10}%`;
}

export function formatDateTimeVi(iso: string | null | undefined, locale?: AppLocale): string {
  if (!iso) return '—';
  const active = locale ?? getLocale();
  try {
    return new Intl.DateTimeFormat(active === 'en' ? 'en-US' : 'vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateVi(iso: string | null | undefined, locale?: AppLocale): string {
  if (!iso) return '—';
  const active = locale ?? getLocale();
  try {
    return new Intl.DateTimeFormat(active === 'en' ? 'en-US' : 'vi-VN', {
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

const ROLE_LABELS_EN: Record<AccountRole, string> = {
  admin: 'Admin',
  accountant: 'Accountant',
  vendor: 'Vendor',
};

export function getRoleLabel(role: AccountRole, locale?: AppLocale): string {
  const active = locale ?? getLocale();
  return active === 'en' ? ROLE_LABELS_EN[role] : ROLE_LABELS[role];
}

export const USER_STATUS_LABELS: Record<'active' | 'disabled', string> = {
  active: 'Hoạt động',
  disabled: 'Đã khóa',
};

const USER_STATUS_LABELS_EN: Record<'active' | 'disabled', string> = {
  active: 'Active',
  disabled: 'Disabled',
};

export function getUserStatusLabel(status: 'active' | 'disabled', locale?: AppLocale): string {
  const active = locale ?? getLocale();
  return active === 'en' ? USER_STATUS_LABELS_EN[status] : USER_STATUS_LABELS[status];
}

export const FRAUD_SEVERITY_META: Record<
  FraudFlag['severity'],
  { label: string; className: string }
> = {
  low: { label: 'Thấp', className: 'bg-muted text-muted-foreground border-border' },
  medium: { label: 'Trung bình', className: 'bg-amber-soft text-amber border-amber/20' },
  high: { label: 'Cao', className: 'bg-rose-soft text-rose border-rose/25' },
  critical: { label: 'Nghiêm trọng', className: 'bg-rose-soft text-rose border-rose/40 font-semibold' },
};

const FRAUD_SEVERITY_EN: Record<FraudFlag['severity'], string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export function getFraudSeverityMeta(severity: FraudFlag['severity'], locale?: AppLocale) {
  const active = locale ?? getLocale();
  const base = FRAUD_SEVERITY_META[severity];
  return active === 'en' ? { ...base, label: FRAUD_SEVERITY_EN[severity] } : base;
}
