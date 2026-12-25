import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  DemoSampleDescriptor,
  ExpenseMismatchReason,
  FraudFlag,
  InvoiceExtractedFields,
  InvoiceLineItem,
  InvoiceSignatureDetails,
} from '@verune/contracts';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import type {
  ExpenseAgentPort,
  ExpenseExtractResult,
  ExpenseMatchResult,
} from '../application/expenses.ports';
import { validateVnMst } from '../domain/mst-validator';

export { validateVnMst };

function xmlTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  return match ? match[1].trim() : null;
}

function parseNumberXml(raw: string | null, fallback = 0, xmlDecimal = true): number {
  if (!raw) return fallback;
  let cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return fallback;
  const sign = cleaned.startsWith('-') ? -1 : 1;
  cleaned = cleaned.replace(/^[+-]/, '');
  if (xmlDecimal) {
    if (/^\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(cleaned) || /^\d{1,3}(\.\d{3})+,\d+$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else {
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  }
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(sign * num) : fallback;
}

function withinTolerance(expected: number, actual: number, tolPct: number, tolVnd: number): boolean {
  const delta = Math.abs(actual - expected);
  if (delta === 0) return true;
  if (expected === 0) return delta <= tolVnd;
  const pctCap = Math.abs(expected) * (tolPct / 100);
  const effectiveCap = tolVnd > 0 && tolPct > 0 ? Math.min(tolVnd, pctCap) : Math.max(tolVnd, pctCap);
  return delta <= effectiveCap;
}

const FALLBACK_DEMO_SAMPLES: Array<{ descriptor: DemoSampleDescriptor; xmlContent: string }> = [
  {
    descriptor: {
      id: 'SAMPLE_CLEAN_XML',
      titleVi: 'Hóa đơn điện tử NĐ123 chuẩn (Khớp 8 trường)',
      subtitleVi: 'XML có chữ ký số hợp lệ, MST mod-11 đúng, khớp 100% số tiền dự kiến.',
      category: 'clean',
      filename: 'INV-2026-0101-clean.xml',
      mimeType: 'application/xml',
      expectedSubtotalVnd: 20000000,
      expectedVatVnd: 2000000,
      expectedTotalVnd: 22000000,
      vendorTaxCode: '0312456782',
      buyerTaxCode: '0101245486',
    },
    xmlContent: `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>1C26TVR</KHHDon><SHDon>00000101</SHDon><NLap>2026-12-20</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Công ty TNHH Thiết Bị Văn Phòng Minh An</Ten><MST>0312456782</MST></NBan><NMua><Ten>Verune Enterprise</Ten><MST>0101245486</MST></NMua><TToan><TgTCThue>20000000</TgTCThue><TgTThue>2000000</TgTThue><TgTTTBSo>22000000</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>M1-26-00000101-009918273645</MCCQT><DSCKS><NBan><Signature><SignatureValue>VALID_DEMO_SIGNATURE</SignatureValue><KeyInfo><X509Data><X509Certificate>CERT</X509Certificate></X509Data></KeyInfo></Signature></NBan></DSCKS></HDon>`,
  },
  {
    descriptor: {
      id: 'SAMPLE_AMOUNT_MISMATCH_XML',
      titleVi: 'Hóa đơn lệch tổng tiền vượt ngưỡng dung sai',
      subtitleVi: 'Tổng thanh toán trên hóa đơn cao hơn 1.650.000đ so với chi phí dự kiến.',
      category: 'mismatch',
      filename: 'INV-2026-0102-mismatch.xml',
      mimeType: 'application/xml',
      expectedSubtotalVnd: 15000000,
      expectedVatVnd: 1500000,
      expectedTotalVnd: 16500000,
      vendorTaxCode: '0312456782',
      buyerTaxCode: '0101245486',
    },
    xmlContent: `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>1C26TVR</KHHDon><SHDon>00000102</SHDon><NLap>2026-12-21</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Công ty TNHH Thiết Bị Văn Phòng Minh An</Ten><MST>0312456782</MST></NBan><NMua><Ten>Verune Enterprise</Ten><MST>0101245486</MST></NMua><TToan><TgTCThue>16500000</TgTCThue><TgTThue>1650000</TgTThue><TgTTTBSo>18150000</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>M1-26-00000102-009918273645</MCCQT><DSCKS><NBan><Signature><SignatureValue>VALID_DEMO_SIGNATURE</SignatureValue><KeyInfo><X509Data><X509Certificate>CERT</X509Certificate></X509Data></KeyInfo></Signature></NBan></DSCKS></HDon>`,
  },
  {
    descriptor: {
      id: 'SAMPLE_MISSING_SIG_XML',
      titleVi: 'Hóa đơn XML thiếu chữ ký số & sai công thức VAT',
      subtitleVi: 'Fraud Shield phát hiện thiếu thẻ DSCKS/Signature và lệch cộng tiền thuế.',
      category: 'fraud',
      filename: 'INV-2026-0103-unsigned.xml',
      mimeType: 'application/xml',
      expectedSubtotalVnd: 12000000,
      expectedVatVnd: 1200000,
      expectedTotalVnd: 13200000,
      vendorTaxCode: '0312456782',
      buyerTaxCode: '0101245486',
    },
    xmlContent: `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>1C26TVR</KHHDon><SHDon>00000103</SHDon><NLap>2026-12-22</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Công ty TNHH Thiết Bị Văn Phòng Minh An</Ten><MST>0312456782</MST></NBan><NMua><Ten>Verune Enterprise</Ten><MST>0101245486</MST></NMua><TToan><TgTCThue>12000000</TgTCThue><TgTThue>1200000</TgTThue><TgTTTBSo>13900000</TgTTTBSo></TToan></NDHDon></DLHDon></HDon>`,
  },
  {
    descriptor: {
      id: 'SAMPLE_RISKY_MST_XML',
      titleVi: 'Cảnh báo Fraud Shield: MST sai mod-11 & thuộc Watchlist',
      subtitleVi: 'MST bên bán không đạt chuẩn kiểm tra mod-11 và trùng danh sách rủi ro.',
      category: 'fraud',
      filename: 'INV-2026-0104-risky-mst.xml',
      mimeType: 'application/xml',
      expectedSubtotalVnd: 8000000,
      expectedVatVnd: 800000,
      expectedTotalVnd: 8800000,
      vendorTaxCode: '0312456782',
      buyerTaxCode: '0101245486',
    },
    xmlContent: `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>1C26TVR</KHHDon><SHDon>00000104</SHDon><NLap>2026-12-23</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Doanh nghiệp Rủi Ro Mẫu</Ten><MST>0312345679</MST></NBan><NMua><Ten>Verune Enterprise</Ten><MST>0101245486</MST></NMua><TToan><TgTCThue>8000000</TgTCThue><TgTThue>800000</TgTThue><TgTTTBSo>8800000</TgTTTBSo></TToan></NDHDon></DLHDon><DSCKS><NBan><Signature><SignatureValue>VALID_DEMO_SIGNATURE</SignatureValue><KeyInfo><X509Data><X509Certificate>CERT</X509Certificate></X509Data></KeyInfo></Signature></NBan></DSCKS></HDon>`,
  },
];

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
        lineItems?: InvoiceLineItem[];
        fieldConfidences?: Record<string, number>;
        signatureDetails?: InvoiceSignatureDetails | null;
      };
      const xml = data.xmlParsedFields ?? null;
      const merged = { ...(xml ?? {}), ...(data.ocrFields ?? {}) };
      const hasDigitalSignature =
        xml && typeof xml.hasDigitalSignature === 'boolean' ? xml.hasDigitalSignature : null;
      const signatureValid =
        xml && typeof xml.signatureValid === 'boolean' ? xml.signatureValid : null;
      const lineItems = Array.isArray(data.lineItems)
        ? data.lineItems
        : Array.isArray(xml?.lineItems)
          ? (xml.lineItems as InvoiceLineItem[])
          : [];

      return {
        provider: data.extractionProvider ?? 'agent-service',
        hasDigitalSignature,
        signatureValid,
        signatureDetails: data.signatureDetails ?? (xml
          ? {
              sellerSigned: Boolean(xml.signatureSellerSigned ?? hasDigitalSignature),
              cqtSigned: Boolean(xml.signatureCqtSigned ?? false),
              signatureValid: Boolean(signatureValid),
              subject: String(xml.signatureSubject ?? ''),
              digestVerified:
                typeof xml.signatureDigestVerified === 'boolean' ? xml.signatureDigestVerified : null,
            }
          : null),
        templateCode: merged.templateCode ? String(merged.templateCode) : null,
        taxAuthorityCode: merged.taxAuthorityCode ? String(merged.taxAuthorityCode) : null,
        sellerBankAccount: merged.sellerBankAccount ? String(merged.sellerBankAccount) : null,
        sellerBankName: merged.sellerBankName ? String(merged.sellerBankName) : null,
        lineItems,
        fieldConfidences:
          data.fieldConfidences && typeof data.fieldConfidences === 'object' ? data.fieldConfidences : {},
        fields: {
          invoiceNumber: String(merged.invoiceNumber ?? ''),
          invoiceSeries: String(merged.invoiceSeries ?? ''),
          issueDate: String(merged.issueDate ?? ''),
          sellerTaxCode: String(merged.sellerTaxCode ?? merged.vendorTaxCode ?? ''),
          buyerTaxCode: String(merged.buyerTaxCode ?? ''),
          subtotalVnd: Math.round(Number(merged.subtotalVnd ?? 0) || 0),
          vatAmountVnd: Math.round(Number(merged.vatAmountVnd ?? 0) || 0),
          totalVnd: Math.round(Number(merged.totalVnd ?? 0) || 0),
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
    extracted: InvoiceExtractedFields;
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
      const data = (await res.json()) as ExpenseMatchResult;
      return {
        matchStatus: data.matchStatus === 'matched' ? 'matched' : 'mismatch',
        mismatchReasons: Array.isArray(data.mismatchReasons) ? data.mismatchReasons : [],
        fraudFindings: Array.isArray(data.fraudFindings) ? data.fraudFindings : [],
        withinTolerance: Boolean(data.withinTolerance),
        deltaTotalVnd: Number(data.deltaTotalVnd ?? 0),
      };
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.error({ event: 'expense_agent_match_failed', error: (err as Error).message });
        throw err;
      }
      this.logger.warn({ event: 'expense_agent_match_fallback', error: (err as Error).message });
      return this.matchLocalFallback(input);
    }
  }

  async listDemoSamples(): Promise<DemoSampleDescriptor[]> {
    const url = new URL('/internal/v1/demo/samples', this.config.API_AGENT_SERVICE_URL);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: this.headers(),
        signal: AbortSignal.timeout(Math.min(this.config.API_AGENT_TIMEOUT_MS, 8000)),
      });
      if (res.ok) {
        const data = (await res.json()) as DemoSampleDescriptor[];
        if (Array.isArray(data) && data.length > 0) return data;
      }
    } catch {
      // Fallback to built-in deterministic samples when agent is unreachable.
    }
    return FALLBACK_DEMO_SAMPLES.map(s => s.descriptor);
  }

  async downloadDemoSample(sampleId: string): Promise<{ filename: string; mimeType: string; content: Buffer } | undefined> {
    const url = new URL(`/internal/v1/demo/samples/${encodeURIComponent(sampleId)}/download`, this.config.API_AGENT_SERVICE_URL);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: this.headers(),
        signal: AbortSignal.timeout(Math.min(this.config.API_AGENT_TIMEOUT_MS, 8000)),
      });
      if (res.ok) {
        const content = Buffer.from(await res.arrayBuffer());
        const disp = res.headers.get('content-disposition') ?? '';
        const match = /filename="([^"]+)"/i.exec(disp);
        const fallback = FALLBACK_DEMO_SAMPLES.find(s => s.descriptor.id === sampleId);
        return {
          filename: match?.[1] ?? fallback?.descriptor.filename ?? `${sampleId}.xml`,
          mimeType: res.headers.get('content-type') ?? fallback?.descriptor.mimeType ?? 'application/xml',
          content,
        };
      }
    } catch {
      // Fallback to built-in sample content.
    }
    const found = FALLBACK_DEMO_SAMPLES.find(s => s.descriptor.id === sampleId);
    if (!found) return undefined;
    return {
      filename: found.descriptor.filename,
      mimeType: found.descriptor.mimeType,
      content: Buffer.from(found.xmlContent, 'utf8'),
    };
  }

  private extractLocalFallback(input: {
    filename: string;
    docType: 'invoice_xml' | 'invoice_pdf' | 'invoice_image';
    content: Buffer;
  }): ExpenseExtractResult {
    const text = input.content.toString('utf8');
    if (input.docType === 'invoice_xml') {
      const nban = /<NBan\b[^>]*>([\s\S]*?)<\/NBan>/i.exec(text)?.[1] ?? '';
      const nmua = /<NMua\b[^>]*>([\s\S]*?)<\/NMua>/i.exec(text)?.[1] ?? '';
      const subtotalVnd = parseNumberXml(xmlTag(text, 'TgTCThue'), 0, true);
      const vatAmountVnd = parseNumberXml(xmlTag(text, 'TgTThue'), 0, true);
      const totalVnd = parseNumberXml(xmlTag(text, 'TgTTTBSo'), subtotalVnd + vatAmountVnd, true);
      const hasSig = /<(?:DSCKS|Signature)\b/i.test(text);
      const hasCert = /<X509Certificate\b/i.test(text);
      const hasSigVal = /<SignatureValue\b/i.test(text);
      return {
        provider: 'local_xml_fallback',
        hasDigitalSignature: hasSig,
        signatureValid: hasSig && hasCert && hasSigVal,
        signatureDetails: {
          sellerSigned: /<NBan\b[\s\S]*?<Signature\b/i.test(text) || hasSig,
          cqtSigned: /<CQT\b[\s\S]*?<Signature\b/i.test(text),
          signatureValid: hasSig && hasCert && hasSigVal,
          subject: xmlTag(text, 'X509SubjectName') ?? '',
          digestVerified: null,
        },
        templateCode: xmlTag(text, 'KHMSHDon'),
        taxAuthorityCode: xmlTag(text, 'MCCQT'),
        sellerBankAccount: xmlTag(nban, 'STKNHang'),
        sellerBankName: xmlTag(nban, 'TNHang'),
        lineItems: [],
        fieldConfidences: {
          invoiceNumber: 1,
          invoiceSeries: 1,
          issueDate: 1,
          sellerTaxCode: 1,
          buyerTaxCode: 1,
          subtotalVnd: 1,
          vatAmountVnd: 1,
          totalVnd: 1,
        },
        fields: {
          invoiceNumber: xmlTag(text, 'SHDon') ?? '',
          invoiceSeries: xmlTag(text, 'KHHDon') ?? '',
          issueDate: xmlTag(text, 'NLap') ?? '',
          sellerTaxCode: xmlTag(nban, 'MST') ?? xmlTag(text, 'MST') ?? '',
          buyerTaxCode: xmlTag(nmua, 'MST') ?? '',
          subtotalVnd,
          vatAmountVnd,
          totalVnd,
        },
      };
    }

    const findNum = (re: RegExp) => parseNumberXml(re.exec(text)?.[1] ?? null, 0, false);
    const subtotalVnd = findNum(/(?:cộng tiền hàng|subtotal)[:\s]*(-?[0-9.,]+)/i);
    const vatAmountVnd = findNum(/(?:tiền thuế|vat)[:\s]*(-?[0-9.,]+)/i);
    const totalVnd = findNum(/(?:tổng cộng|tổng tiền thanh toán|total)[:\s]*(-?[0-9.,]+)/i) || subtotalVnd + vatAmountVnd;
    return {
      provider: 'local_text_fallback',
      hasDigitalSignature: null,
      lineItems: [],
      fieldConfidences: {},
      fields: {
        invoiceNumber: /(?:số hóa đơn|invoice\s*(?:no|number))[:\s#]*([A-Z0-9/-]+)/i.exec(text)?.[1] ?? '',
        invoiceSeries: /(?:ký hiệu|series)[:\s]*([A-Z0-9/-]+)/i.exec(text)?.[1] ?? '',
        issueDate: /(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/.exec(text)?.[1] ?? '',
        sellerTaxCode: /(?:mst(?:\s*bên bán)?|mã số thuế)[:\s]*(\d{10}(?:-\d{3})?)/i.exec(text)?.[1] ?? '',
        buyerTaxCode: /(?:mst\s*bên mua|buyer\s*tax\s*code)[:\s]*(\d{10}(?:-\d{3})?)/i.exec(text)?.[1] ?? '',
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
    extracted: InvoiceExtractedFields;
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
    const exp = input.expected;
    const ext = input.extracted;
    const reasons: ExpenseMismatchReason[] = [];
    const fraudFindings: FraudFlag[] = [];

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
    if (exp.buyerTaxCode && !ext.buyerTaxCode.trim()) {
      reasons.push({
        code: 'MISSING_BUYER_TAX_CODE',
        field: 'buyerTaxCode',
        expected: exp.buyerTaxCode,
        actual: null,
        messageVi: `Không trích xuất được MST bên mua (yêu cầu khớp ${exp.buyerTaxCode}).`,
      });
    } else if (exp.buyerTaxCode && ext.buyerTaxCode && exp.buyerTaxCode.trim() !== ext.buyerTaxCode.trim()) {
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
      if (
        (ext.subtotalVnd !== 0 || ext.vatAmountVnd !== 0 || ext.totalVnd !== 0) &&
        Math.abs(ext.subtotalVnd + ext.vatAmountVnd - ext.totalVnd) > 2
      ) {
        fraudFindings.push({
          code: 'VAT_FORMULA_MISMATCH',
          severity: 'high',
          titleVi: 'Sai lệch công thức tiền trước thuế + VAT != tổng thanh toán',
          detailVi: `${ext.subtotalVnd} + ${ext.vatAmountVnd} != ${ext.totalVnd}`,
          evidence: { subtotalVnd: ext.subtotalVnd, vatAmountVnd: ext.vatAmountVnd, totalVnd: ext.totalVnd },
        });
      }
      if (input.hasDigitalSignature === false) {
        fraudFindings.push({
          code: 'MISSING_DIGITAL_SIGNATURE',
          severity: 'high',
          titleVi: 'Hóa đơn XML thiếu chữ ký số (DSCKS/Signature)',
          detailVi: 'Không tìm thấy chữ ký số hợp lệ theo NĐ123/TT78.',
          evidence: {},
        });
      }
      const key = `${ext.sellerTaxCode.trim()}|${ext.invoiceSeries.trim()}|${ext.invoiceNumber.trim()}`;
      if (
        (input.sha256 && (input.existingDocHashes ?? []).includes(input.sha256)) ||
        (ext.invoiceNumber && (input.existingInvoiceKeys ?? []).includes(key))
      ) {
        fraudFindings.push({
          code: 'DUPLICATE_INVOICE',
          severity: 'critical',
          titleVi: 'Phát hiện hóa đơn trùng lặp',
          detailVi: 'Tệp hoặc số hóa đơn đã tồn tại trong tổ chức.',
          evidence: { key },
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
