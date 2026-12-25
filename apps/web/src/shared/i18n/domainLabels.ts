import type { ExtractionJobStatus, FraudCode, FraudFlag, ExpenseMismatchReason } from '@verune/contracts';
import type { AppLocale } from './i18n';

export const FRAUD_RULE_LABELS: Record<
  FraudCode,
  { titleVi: string; titleEn: string; shortEn: string }
> = {
  MST_WATCHLIST_HIT: {
    titleVi: 'MST nằm trong Watchlist rủi ro',
    titleEn: 'Tax ID Watchlist Hit',
    shortEn: 'Seller tax ID is flagged on the organization risk watchlist.',
  },
  DUPLICATE_INVOICE: {
    titleVi: 'Trùng hóa đơn (SHA-256 / Số HĐ)',
    titleEn: 'Duplicate Invoice Detected',
    shortEn: 'Identical file hash or invoice series/number already exists in this organization.',
  },
  MST_CHECKSUM_INVALID: {
    titleVi: 'Sai thuật toán kiểm tra MST (mod-11)',
    titleEn: 'Invalid Vietnam Tax ID Checksum (mod-11)',
    shortEn: 'Seller or buyer tax ID failed the official Vietnam mod-11 checksum.',
  },
  VAT_FORMULA_MISMATCH: {
    titleVi: 'Sai công thức tính thuế GTGT',
    titleEn: 'VAT Formula Mismatch',
    shortEn: 'Subtotal + VAT does not match grand total or violates standard VAT rate math.',
  },
  MISSING_DIGITAL_SIGNATURE: {
    titleVi: 'XML thiếu chữ ký số điện tử',
    titleEn: 'Missing XML Digital Signature',
    shortEn: 'Decree 123 XML e-invoice is missing a valid XMLDSig seller/tax-authority signature.',
  },
};

export function getFraudCodeLabel(code: string, locale: AppLocale): string {
  const entry = FRAUD_RULE_LABELS[code as FraudCode];
  if (!entry) return code;
  return locale === 'en' ? entry.titleEn : entry.titleVi;
}

export function getFraudFlagMessage(flag: FraudFlag, locale: AppLocale): string {
  if (locale === 'vi') return flag.detailVi;
  const entry = FRAUD_RULE_LABELS[flag.code as FraudCode];
  return entry ? entry.shortEn : flag.detailVi;
}

const MISMATCH_CODE_EN: Record<string, string> = {
  SUBTOTAL_MISMATCH: 'Extracted subtotal differs from expected expense subtotal beyond tolerance.',
  VAT_MISMATCH: 'Extracted VAT amount differs from expected VAT beyond tolerance.',
  TOTAL_MISMATCH: 'Extracted grand total differs from expected total beyond tolerance.',
  SELLER_TAX_CODE_MISMATCH: 'Extracted seller Tax ID does not match the assigned vendor.',
  BUYER_TAX_CODE_MISMATCH: 'Extracted buyer Tax ID does not match your enterprise Tax ID.',
  MISSING_INVOICE_NUMBER: 'Invoice number could not be extracted from the document.',
  MISSING_ISSUE_DATE: 'Invoice issue date (NLap) could not be extracted from the document.',
  MISSING_SELLER_TAX_CODE: 'Seller Tax ID could not be extracted from the document.',
  MISSING_BUYER_TAX_CODE: 'Buyer Tax ID could not be extracted from the document.',
};

export function getMismatchReasonMessage(reason: ExpenseMismatchReason, locale: AppLocale): string {
  if (locale === 'vi') return reason.messageVi;
  const base = MISMATCH_CODE_EN[reason.code];
  if (!base) return reason.messageVi;
  if (typeof reason.deltaVnd === 'number' && reason.deltaVnd !== 0) {
    const sign = reason.deltaVnd > 0 ? '+' : '';
    return `${base} (Delta: ${sign}${reason.deltaVnd.toLocaleString('en-US')} VND)`;
  }
  return base;
}

export function getExtractionJobStatusLabel(status: ExtractionJobStatus, locale: AppLocale): string {
  if (locale === 'en') {
    const map: Record<ExtractionJobStatus, string> = {
      queued: 'Queued',
      processing: 'Extracting',
      retrying: 'Retrying',
      completed: 'Completed',
      failed: 'Failed',
    };
    return map[status] ?? status;
  }
  const mapVi: Record<ExtractionJobStatus, string> = {
    queued: 'Đang chờ',
    processing: 'Đang trích xuất',
    retrying: 'Đang thử lại',
    completed: 'Hoàn tất',
    failed: 'Thất bại',
  };
  return mapVi[status] ?? status;
}

export function getDemoSampleCopy(
  sample: { id: string; titleVi: string; subtitleVi: string },
  locale: AppLocale,
): { title: string; subtitle: string } {
  if (locale === 'vi') {
    return { title: sample.titleVi, subtitle: sample.subtitleVi };
  }
  if (sample.id === 'user-upload') {
    return {
      title: sample.titleVi,
      subtitle: 'Uploaded directly for temporary Decree 123 OCR & Fraud Shield inspection (not stored).',
    };
  }
  const lower = sample.id.toLowerCase();
  if (lower.includes('clean') || lower.includes('valid') || lower.includes('xml')) {
    return {
      title: `Decree 123 Signed XML Invoice (${sample.id})`,
      subtitle: 'Valid XML e-invoice with verified XMLDSig signature matching all 8 expected fields.',
    };
  }
  if (lower.includes('mismatch') || lower.includes('delta') || lower.includes('pdf')) {
    return {
      title: `Amount Variance PDF Invoice (${sample.id})`,
      subtitle: 'PDF invoice exhibiting subtotal/total variance beyond enterprise matching tolerance.',
    };
  }
  if (lower.includes('fraud') || lower.includes('watchlist') || lower.includes('unsigned')) {
    return {
      title: `Fraud Shield Risk Sample (${sample.id})`,
      subtitle: 'Triggers high-severity Fraud Shield rules (Watchlist Tax ID, checksum, or missing signature).',
    };
  }
  return {
    title: sample.titleVi,
    subtitle: sample.subtitleVi,
  };
}
