import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ExpenseMismatchReason, FraudFlag, OjtExtractedFields } from '@verune/contracts';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import type {
  ExpenseAgentPort,
  ExpenseExtractResult,
  ExpenseMatchResult,
} from '../application/expenses.ports';

function xmlTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  return match ? match[1].trim() : null;
}

function parseIntOr(raw: string | null, fallback = 0): number {
  if (!raw) return fallback;
  const num = Number.parseInt(raw.replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(num) ? num : fallback;
}

export function validateVnMst(taxCode: string): boolean {
  const cleaned = taxCode.replace(/\s+/g, '').trim();
  let base: string;
  if (/^\d{10}$/.test(cleaned)) {
    base = cleaned;
  } else if (/^\d{10}-\d{3}$/.test(cleaned)) {
    const [head, branch] = cleaned.split('-');
    if (branch === '000') return false;
    base = head;
  } else {
    return false;
  }
  const weights = [31, 29, 23, 19, 17, 13, 7, 5, 3];
  const sum = weights.reduce((acc, w, idx) => acc + Number(base[idx]) * w, 0);
  const rem = sum % 11;
  if (rem === 0) return false;
  return Number(base[9]) === 10 - rem;
}

function withinTolerance(expected: number, actual: number, tolPct: number, tolVnd: number): boolean {
  const delta = Math.abs(actual - expected);
  if (delta === 0 || delta <= tolVnd) return true;
  if (expected > 0 && (delta / expected) * 100 <= tolPct) return true;
  return false;
}

@Injectable()
export class HttpExpenseAgentClient implements ExpenseAgentPort {
  private readonly logger = new Logger(HttpExpenseAgentClient.name);

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  private headers(): Record<string, string> {
    return {
      'content-type': 'application/json',
      ...(this.config.API_AGENT_SERVICE_SECRET
        ? { 'x-agent-internal-secret': this.config.API_AGENT_SERVICE_SECRET }
        : {}),
    };
  }

  async extract(input: {
    filename: string;
    mimeType: string;
    docType: 'invoice_xml' | 'invoice_pdf' | 'invoice_image';
    content: Buffer;
  }): Promise<ExpenseExtractResult> {
    const url = new URL('/internal/v1/reconciliation/extract', this.config.API_AGENT_SERVICE_URL);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({
          filename: input.filename,
          mimeType: input.mimeType,
          docType: input.docType,
          contentBase64: input.content.toString('base64'),
        }),
        signal: AbortSignal.timeout(this.config.API_AGENT_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Agent extract HTTP ${res.status}`);
      const data = (await res.json()) as {
        extractionProvider?: string;
        ocrFields?: Record<string, unknown>;
        xmlParsedFields?: Record<string, unknown> | null;
      };
      const merged = { ...(data.xmlParsedFields ?? {}), ...(data.ocrFields ?? {}) };
      return {
        provider: data.extractionProvider ?? 'agent-service',
        hasDigitalSignature:
          data.xmlParsedFields && typeof data.xmlParsedFields.hasDigitalSignature === 'boolean'
            ? data.xmlParsedFields.hasDigitalSignature
            : null,
        fields: {
          invoiceNumber: String(merged.invoiceNumber ?? ''),
          invoiceSeries: String(merged.invoiceSeries ?? ''),
          issueDate: String(merged.issueDate ?? ''),
          sellerTaxCode: String(merged.sellerTaxCode ?? merged.vendorTaxCode ?? ''),
          buyerTaxCode: String(merged.buyerTaxCode ?? ''),
          subtotalVnd: Math.max(0, Math.round(Number(merged.subtotalVnd ?? 0) || 0)),
          vatAmountVnd: Math.max(0, Math.round(Number(merged.vatAmountVnd ?? 0) || 0)),
          totalVnd: Math.max(0, Math.round(Number(merged.totalVnd ?? 0) || 0)),
        },
      };
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.error({ event: 'expense_agent_extract_failed', error: (err as Error).message });
        throw err;
      }
      this.logger.warn({ event: 'expense_agent_extract_fallback', error: (err as Error).message });
      return this.extractLocalFallback(input);
    }
  }

  async match(input: {
    expected: {
      code: string;
      expectedSubtotalVnd: number;
      expectedVatVnd: number;
      expectedTotalVnd: number;
      vendorTaxCode: string;
      buyerTaxCode: string;
      currency: string;
    };
    extracted: OjtExtractedFields;
    tolerancePct?: number;
    toleranceVnd?: number;
    runFraudShield: boolean;
    sha256?: string;
    existingDocHashes?: string[];
    existingInvoiceKeys?: string[];
    hasDigitalSignature?: boolean | null;
    watchlistTaxCodes?: string[];
  }): Promise<ExpenseMatchResult> {
    const url = new URL('/internal/v1/expenses/match', this.config.API_AGENT_SERVICE_URL);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({
          expected: input.expected,
          extracted: input.extracted,
          tolerancePct: input.tolerancePct ?? 2.0,
          toleranceVnd: input.toleranceVnd ?? 50000,
          runFraudShield: input.runFraudShield,
          sha256: input.sha256 ?? '',
          existingDocHashes: input.existingDocHashes ?? [],
          existingInvoiceKeys: input.existingInvoiceKeys ?? [],
          hasDigitalSignature: input.hasDigitalSignature ?? null,
          watchlistTaxCodes: input.watchlistTaxCodes ?? [],
        }),
        signal: AbortSignal.timeout(this.config.API_AGENT_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Agent match HTTP ${res.status}`);
      return (await res.json()) as ExpenseMatchResult;
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.warn({ event: 'expense_agent_match_fallback_prod', error: (err as Error).message });
      }
      return this.matchLocalFallback(input);
    }
  }

  private extractLocalFallback(input: {
    filename: string;
    docType: 'invoice_xml' | 'invoice_pdf' | 'invoice_image';
    content: Buffer;
  }): ExpenseExtractResult {
    const text = input.content.toString('utf8');
    if (input.docType === 'invoice_xml' || text.includes('<HDon')) {
      const nban = xmlTag(text, 'NBan') ?? text;
      const nmua = xmlTag(text, 'NMua') ?? '';
      const dscks = xmlTag(text, 'DSCKS');
      const subtotalVnd = parseIntOr(xmlTag(text, 'TgTCThue'), 0);
      const vatAmountVnd = parseIntOr(xmlTag(text, 'TgTThue'), 0);
      const totalVnd = parseIntOr(xmlTag(text, 'TgTTTBSo'), subtotalVnd + vatAmountVnd);
      return {
        provider: 'local_xml_fallback',
        hasDigitalSignature: Boolean(dscks && /<Signature/i.test(dscks)),
        fields: {
          invoiceNumber: xmlTag(text, 'SHDon') ?? '',
          invoiceSeries: xmlTag(text, 'KHHDon') ?? '',
          issueDate: xmlTag(text, 'NLap') ?? '',
          sellerTaxCode: xmlTag(nban, 'MST') ?? '',
          buyerTaxCode: xmlTag(nmua, 'MST') ?? '',
          subtotalVnd,
          vatAmountVnd,
          totalVnd,
        },
      };
    }

    const invNo = /(?:Số\s*hóa\s*đơn|Invoice\s*No\.?)\s*[:#]?\s*([A-Z0-9\-/]{2,24})/i.exec(text)?.[1] ?? '';
    const series = /(?:Ký\s*hiệu|Series)\s*[:#]?\s*([A-Z0-9\-/]{2,16})/i.exec(text)?.[1] ?? '';
    const issueDate = /(?:Ngày\s*lập|Issue\s*Date)\s*[:#]?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/i.exec(text)?.[1] ?? '';
    const msts = [...text.matchAll(/(?:MST|Tax\s*Code)\s*[:#]?\s*(\d{10}(?:-\d{3})?)/gi)].map(m => m[1]);
    const subtotalVnd = parseIntOr(/(?:Tiền\s*hàng\s*chưa\s*thuế|Cộng\s*tiền\s*hàng|Subtotal)\s*[:#]?\s*([0-9.,]+)/i.exec(text)?.[1] ?? null, 0);
    const vatAmountVnd = parseIntOr(/(?:Tiền\s*thuế\s*GTGT|VAT\s*Amount)\s*[:#]?\s*([0-9.,]+)/i.exec(text)?.[1] ?? null, 0);
    const totalVnd = parseIntOr(/(?:Tổng\s*cộng|Grand\s*Total)\s*[:#]?\s*([0-9.,]+)/i.exec(text)?.[1] ?? null, subtotalVnd + vatAmountVnd);
    return {
      provider: 'local_text_fallback',
      hasDigitalSignature: null,
      fields: {
        invoiceNumber: invNo,
        invoiceSeries: series,
        issueDate,
        sellerTaxCode: msts[0] ?? '',
        buyerTaxCode: msts[1] ?? '',
        subtotalVnd,
        vatAmountVnd,
        totalVnd,
      },
    };
  }

  private matchLocalFallback(input: {
    expected: {
      expectedSubtotalVnd: number;
      expectedVatVnd: number;
      expectedTotalVnd: number;
      vendorTaxCode: string;
      buyerTaxCode: string;
    };
    extracted: OjtExtractedFields;
    tolerancePct?: number;
    toleranceVnd?: number;
    runFraudShield: boolean;
    sha256?: string;
    existingDocHashes?: string[];
    existingInvoiceKeys?: string[];
    hasDigitalSignature?: boolean | null;
    watchlistTaxCodes?: string[];
  }): ExpenseMatchResult {
    const tolPct = input.tolerancePct ?? 2.0;
    const tolVnd = input.toleranceVnd ?? 50000;
    const reasons: ExpenseMismatchReason[] = [];
    const fraudFindings: FraudFlag[] = [];
    const exp = input.expected;
    const ext = input.extracted;

    if (!ext.invoiceNumber.trim()) {
      reasons.push({ code: 'MISSING_INVOICE_NUMBER', field: 'invoiceNumber', messageVi: 'Thiếu số hóa đơn.' });
    }
    if (!ext.invoiceSeries.trim()) {
      reasons.push({ code: 'MISSING_INVOICE_SERIES', field: 'invoiceSeries', messageVi: 'Thiếu ký hiệu hóa đơn.' });
    }
    if (!ext.issueDate.trim()) {
      reasons.push({ code: 'MISSING_ISSUE_DATE', field: 'issueDate', messageVi: 'Thiếu ngày lập hóa đơn.' });
    }
    if (!ext.sellerTaxCode.trim()) {
      reasons.push({ code: 'MISSING_SELLER_TAX_CODE', field: 'sellerTaxCode', messageVi: 'Thiếu MST bên bán.' });
    } else if (exp.vendorTaxCode && exp.vendorTaxCode.trim() !== ext.sellerTaxCode.trim()) {
      reasons.push({
        code: 'SELLER_TAX_CODE_MISMATCH',
        field: 'sellerTaxCode',
        expected: exp.vendorTaxCode,
        actual: ext.sellerTaxCode,
        messageVi: `MST bên bán (${ext.sellerTaxCode}) không khớp nhà cung cấp (${exp.vendorTaxCode}).`,
      });
    }
    if (exp.buyerTaxCode && ext.buyerTaxCode && exp.buyerTaxCode.trim() !== ext.buyerTaxCode.trim()) {
      reasons.push({
        code: 'BUYER_TAX_CODE_MISMATCH',
        field: 'buyerTaxCode',
        expected: exp.buyerTaxCode,
        actual: ext.buyerTaxCode,
        messageVi: `MST bên mua (${ext.buyerTaxCode}) không khớp doanh nghiệp (${exp.buyerTaxCode}).`,
      });
    }
    if (!withinTolerance(exp.expectedSubtotalVnd, ext.subtotalVnd, tolPct, tolVnd)) {
      reasons.push({
        code: 'SUBTOTAL_MISMATCH',
        field: 'subtotalVnd',
        expected: exp.expectedSubtotalVnd,
        actual: ext.subtotalVnd,
        deltaVnd: ext.subtotalVnd - exp.expectedSubtotalVnd,
        messageVi: `Tiền trước thuế (${ext.subtotalVnd}) lệch dự kiến (${exp.expectedSubtotalVnd}).`,
      });
    }
    if (!withinTolerance(exp.expectedVatVnd, ext.vatAmountVnd, tolPct, tolVnd)) {
      reasons.push({
        code: 'VAT_MISMATCH',
        field: 'vatAmountVnd',
        expected: exp.expectedVatVnd,
        actual: ext.vatAmountVnd,
        deltaVnd: ext.vatAmountVnd - exp.expectedVatVnd,
        messageVi: `Thuế GTGT (${ext.vatAmountVnd}) lệch dự kiến (${exp.expectedVatVnd}).`,
      });
    }
    const deltaTotalVnd = ext.totalVnd - exp.expectedTotalVnd;
    if (!withinTolerance(exp.expectedTotalVnd, ext.totalVnd, tolPct, tolVnd)) {
      reasons.push({
        code: 'TOTAL_MISMATCH',
        field: 'totalVnd',
        expected: exp.expectedTotalVnd,
        actual: ext.totalVnd,
        deltaVnd: deltaTotalVnd,
        messageVi: `Tổng tiền (${ext.totalVnd}) lệch dự kiến (${exp.expectedTotalVnd}).`,
      });
    }

    if (input.runFraudShield) {
      if (ext.sellerTaxCode && !validateVnMst(ext.sellerTaxCode)) {
        fraudFindings.push({
          code: 'MST_CHECKSUM_INVALID',
          severity: 'high',
          titleVi: 'MST bên bán sai chữ số kiểm tra mod-11',
          detailVi: `MST '${ext.sellerTaxCode}' không hợp lệ.`,
          evidence: { sellerTaxCode: ext.sellerTaxCode },
        });
      }
      const watch = new Set((input.watchlistTaxCodes ?? []).map(w => w.trim().split('-')[0]));
      if (ext.sellerTaxCode && watch.has(ext.sellerTaxCode.trim().split('-')[0])) {
        fraudFindings.push({
          code: 'MST_WATCHLIST_HIT',
          severity: 'critical',
          titleVi: 'MST bên bán nằm trong danh sách cảnh báo (Watchlist)',
          detailVi: `MST '${ext.sellerTaxCode}' trùng danh sách rủi ro.`,
          evidence: { sellerTaxCode: ext.sellerTaxCode },
        });
      }
      if (ext.subtotalVnd > 0 && Math.abs(ext.subtotalVnd + ext.vatAmountVnd - ext.totalVnd) > 2) {
        fraudFindings.push({
          code: 'VAT_FORMULA_MISMATCH',
          severity: 'high',
          titleVi: 'Sai lệch công thức tiền hàng + VAT ≠ tổng tiền',
          detailVi: `${ext.subtotalVnd} + ${ext.vatAmountVnd} ≠ ${ext.totalVnd}.`,
          evidence: {},
        });
      }
      if (input.hasDigitalSignature === false) {
        fraudFindings.push({
          code: 'MISSING_DIGITAL_SIGNATURE',
          severity: 'high',
          titleVi: 'Hóa đơn XML thiếu chữ ký số <DSCKS>',
          detailVi: 'Không tìm thấy chữ ký số hợp lệ.',
          evidence: {},
        });
      }
      const invKey = ext.sellerTaxCode && ext.invoiceNumber ? `${ext.sellerTaxCode}|${ext.invoiceSeries}|${ext.invoiceNumber}` : '';
      if (
        (input.sha256 && (input.existingDocHashes ?? []).includes(input.sha256)) ||
        (invKey && (input.existingInvoiceKeys ?? []).includes(invKey))
      ) {
        fraudFindings.push({
          code: 'DUPLICATE_INVOICE',
          severity: 'high',
          titleVi: 'Phát hiện hóa đơn trùng lặp',
          detailVi: `Hóa đơn ${ext.invoiceNumber} đã tồn tại.`,
          evidence: { invoiceKey: invKey },
        });
      }
    }

    return {
      matchStatus: reasons.length === 0 ? 'matched' : 'mismatch',
      mismatchReasons: reasons,
      fraudFindings,
      withinTolerance: reasons.length === 0,
      deltaTotalVnd,
    };
  }
}
