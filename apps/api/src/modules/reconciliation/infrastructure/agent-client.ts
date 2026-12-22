import { threeWaySummarySchema, fraudFlagSchema, semanticMatchSchema, riskLevelSchema } from '@pyneath/contracts';
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type {
  BundleStatus,
  DiscrepancyItem,
  DocType,
  FraudFlag,
  OcrBoundingBox,
  OverallMatchStatus,
  PipelineTraceStep,
  RiskLevel,
  SemanticMatch,
  ShowcaseScenario,
  ThreeWaySummary,
  XmlParsedFields,
} from '@pyneath/contracts';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import type {
  AgentClientPort,
  EvaluateBundleInput,
  EvaluateBundleOutput,
  ExtractDocumentOutput,
  ExtractedLineItemInput,
} from '../application/reconciliation.ports';
import { normalizeMst, validateVnMst } from '../domain/mst-validator';

function xmlTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  return match ? match[1].trim() : null;
}

function parseIntOr(raw: string | null, fallback = 0): number {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[^0-9-]/g, '');
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) ? num : fallback;
}

function parseFloatOr(raw: string | null, fallback = 0): number {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

function parseNd123XmlFallback(xml: string): XmlParsedFields {
  const lineItems: XmlParsedFields['lineItems'] = [];
  const lineRegex = /<HHDVu>([\s\S]*?)<\/HHDVu>/gi;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = lineRegex.exec(xml)) !== null) {
    const block = match[1];
    const lineTotalVnd = parseIntOr(xmlTag(block, 'ThTien'), 0);
    const vatRate = parseFloatOr(xmlTag(block, 'TSuat'), 10);
    const vatAmountVnd = parseIntOr(xmlTag(block, 'TThue'), Math.round((lineTotalVnd * vatRate) / 100));
    lineItems.push({
      lineNo: parseIntOr(xmlTag(block, 'STT'), idx),
      sku: xmlTag(block, 'MHHDVu') ?? '',
      description: xmlTag(block, 'THHDVu') ?? `Mục ${idx}`,
      unit: xmlTag(block, 'DVTinh') ?? 'cái',
      quantity: parseFloatOr(xmlTag(block, 'SLuong'), 1),
      unitPriceVnd: parseIntOr(xmlTag(block, 'DGia'), 0),
      vatRate,
      vatAmountVnd,
      lineTotalVnd,
    });
    idx++;
  }

  const nban = xmlTag(xml, 'NBan') ?? xml;
  const nmua = xmlTag(xml, 'NMua') ?? '';
  const dscks = xmlTag(xml, 'DSCKS');
  const hasDigitalSignature = Boolean(dscks && /<Signature/i.test(dscks));
  const signatureValid = Boolean(hasDigitalSignature && /<SignatureValue>/i.test(dscks ?? ''));
  const subtotalVnd = parseIntOr(xmlTag(xml, 'TgTCThue'), 0);
  const vatAmountVnd = parseIntOr(xmlTag(xml, 'TgTThue'), 0);
  const totalVnd = parseIntOr(xmlTag(xml, 'TgTTTBSo'), subtotalVnd + vatAmountVnd);
  const vatRate = parseFloatOr(xmlTag(xml, 'TSuat'), 10);
  const vatFormulaValid =
    Math.abs(Math.round((subtotalVnd * vatRate) / 100) - vatAmountVnd) <= 2 &&
    Math.abs(subtotalVnd + vatAmountVnd - totalVnd) <= 2;

  return {
    invoiceNumber: xmlTag(xml, 'SHDon'),
    invoiceSeries: xmlTag(xml, 'KHHDon'),
    templateCode: xmlTag(xml, 'KHMSHDon'),
    issueDate: xmlTag(xml, 'NLap'),
    sellerName: xmlTag(nban, 'Ten'),
    sellerTaxCode: xmlTag(nban, 'MST'),
    buyerName: xmlTag(nmua, 'Ten'),
    buyerTaxCode: xmlTag(nmua, 'MST'),
    sellerBankAccount: xmlTag(nban, 'STKNHang'),
    sellerBankName: xmlTag(nban, 'TNHang'),
    currency: xmlTag(xml, 'DVTTe') ?? 'VND',
    subtotalVnd,
    vatRate,
    vatAmountVnd,
    totalVnd,
    hasDigitalSignature,
    signatureValid,
    signatureSubject: xmlTag(xml, 'X509SubjectName'),
    vatFormulaValid,
    lineItems,
  };
}

function normalizeDiscrepancy(raw: Record<string, unknown>): DiscrepancyItem {
  const sev = raw.severity === 'low' || raw.severity === 'medium' || raw.severity === 'high'
    ? raw.severity
    : 'high';
  return {
    code: String(raw.code ?? 'DISCREPANCY'),
    severity: sev,
    field: String(raw.field ?? 'unknown'),
    poValue: raw.poValue === null || raw.poValue === undefined ? null : String(raw.poValue),
    grnValue: raw.grnValue === null || raw.grnValue === undefined ? null : String(raw.grnValue),
    invoiceValue: raw.invoiceValue === null || raw.invoiceValue === undefined ? null : String(raw.invoiceValue),
    deltaVnd: typeof raw.deltaVnd === 'number' ? Math.round(raw.deltaVnd) : null,
    withinTolerance: Boolean(raw.withinTolerance),
    messageVi: String(raw.messageVi ?? ''),
  };
}

function normalizeThreeWaySummary(
  raw: Record<string, unknown> | undefined,
  discrepancies: DiscrepancyItem[],
): ThreeWaySummary {
  const s = raw ?? {};
  return {
    poMatched: Boolean(s.poMatched),
    grnMatched: Boolean(s.grnMatched),
    poTotalVnd: typeof s.poTotalVnd === 'number' ? Math.round(s.poTotalVnd) : null,
    invoiceSubtotalVnd: typeof s.invoiceSubtotalVnd === 'number' ? Math.round(s.invoiceSubtotalVnd) : null,
    invoiceVatVnd: typeof s.invoiceVatVnd === 'number' ? Math.round(s.invoiceVatVnd) : null,
    invoiceTotalVnd: typeof s.invoiceTotalVnd === 'number' ? Math.round(s.invoiceTotalVnd) : null,
    totalDeltaVnd: typeof s.totalDeltaVnd === 'number'
      ? Math.round(s.totalDeltaVnd)
      : typeof s.deltaTotalVnd === 'number'
        ? Math.round(s.deltaTotalVnd)
        : 0,
    withinTolerance:
      typeof s.withinTolerance === 'boolean'
        ? s.withinTolerance
        : !discrepancies.some(item => !item.withinTolerance),
    matchedLinesCount: typeof s.matchedLinesCount === 'number' ? s.matchedLinesCount : 0,
    totalLinesCount:
      typeof s.totalLinesCount === 'number'
        ? s.totalLinesCount
        : typeof s.totalInvoiceLines === 'number'
          ? s.totalInvoiceLines
          : 0,
  };
}

function normalizePipelineTrace(rawSteps: unknown): PipelineTraceStep[] {
  if (!Array.isArray(rawSteps)) return [];
  const nowIso = new Date().toISOString();
  return rawSteps.map(step => {
    const obj = (step ?? {}) as Record<string, unknown>;
    const rawStatus = obj.status;
    const status: 'ok' | 'warning' | 'error' =
      rawStatus === 'warning' ? 'warning' : rawStatus === 'error' ? 'error' : 'ok';
    return {
      step: String(obj.step ?? obj.stage ?? 'pipeline_step'),
      status,
      durationMs: typeof obj.durationMs === 'number' ? obj.durationMs : 1,
      detail: String(obj.detail ?? obj.summaryVi ?? ''),
      timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : nowIso,
    };
  });
}

const SCENARIO_EXPECTED_STATUS: Record<string, BundleStatus> = {
  S1_CLEAN_MATCH: 'proposed_approval',
  S2_PRICE_QTY_MISMATCH: 'discrepancy',
  S3_XML_PDF_TAMPER: 'fraud_flagged',
  S4_SCANNED_LOW_CONFIDENCE: 'needs_review',
  S5_BEC_RISKY_MST: 'fraud_flagged',
  S6_SEMANTIC_BUNDLED_ZIP: 'proposed_approval',
};

const FALLBACK_SCENARIOS: ShowcaseScenario[] = [
  {
    id: 'S1_CLEAN_MATCH',
    code: 'S1',
    titleVi: 'S1: Khớp 3 chiều hoàn hảo (XML NĐ123 + PDF + PO + GRN)',
    subtitleVi: 'Hóa đơn điện tử ký số <DSCKS> khớp tuyệt đối PO & GRN',
    descriptionVi: 'Bộ chứng từ chuẩn gồm XML NĐ123/TT78 có chữ ký số hợp lệ, bản thể hiện PDF, PO và GRN kho khớp 100%.',
    expectedOutcomeVi: 'Hệ thống tự động đề xuất phê duyệt (proposed_approval / matched).',
    expectedStatus: 'proposed_approval',
    highlights: ['NĐ123 XML', '3-Way Match', 'Tự động duyệt'],
    files: [
      {
        filename: 'INV-2026-0001.xml',
        mimeType: 'application/xml',
        docType: 'invoice_xml',
        descriptionVi: 'Hóa đơn điện tử XML NĐ123/TT78 có chữ ký số <DSCKS>',
        downloadPath: '/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml',
      },
    ],
  },
  {
    id: 'S2_PRICE_QTY_MISMATCH',
    code: 'S2',
    titleVi: 'S2: Lệch đơn giá & số lượng vượt dung sai PO/GRN',
    subtitleVi: 'Hóa đơn đòi thanh toán 12 cuộn x 2.85M trong khi GRN chỉ nhận 10 cuộn x 2.5M',
    descriptionVi: 'Phát hiện hóa đơn xuất vượt số lượng thực nhận kho và đơn giá vượt ngưỡng dung sai.',
    expectedOutcomeVi: 'Trạng thái discrepancy, AI soạn thư giải trình gửi nhà cung cấp.',
    expectedStatus: 'discrepancy',
    highlights: ['3-Way Mismatch', 'Vượt dung sai', 'AI Clarification'],
    files: [
      {
        filename: 'INV-2026-0002.xml',
        mimeType: 'application/xml',
        docType: 'invoice_xml',
        descriptionVi: 'Hóa đơn điện tử XML lệch đơn giá và số lượng',
        downloadPath: '/showcase/scenarios/S2_PRICE_QTY_MISMATCH/download/INV-2026-0002.xml',
      },
    ],
  },
  {
    id: 'S3_XML_PDF_TAMPER',
    code: 'S3',
    titleVi: 'S3: Gian lận chỉnh sửa PDF sai lệch XML ký số gốc',
    subtitleVi: 'Bản PDF thể hiện bị sửa tổng tiền & đổi STK so với XML gốc',
    descriptionVi: 'Đối chiếu chéo phát hiện PDF bị chỉnh sửa khác biệt với XML ký số gốc.',
    expectedOutcomeVi: 'Cảnh báo CRITICAL: XML_PDF_TAMPER & BANK_ACCOUNT_CHANGED.',
    expectedStatus: 'fraud_flagged',
    highlights: ['Fraud Shield', 'XML vs PDF Tamper', 'Critical Block'],
    files: [
      {
        filename: 'INV-2026-0003.xml',
        mimeType: 'application/xml',
        docType: 'invoice_xml',
        descriptionVi: 'Hóa đơn điện tử XML gốc',
        downloadPath: '/showcase/scenarios/S3_XML_PDF_TAMPER/download/INV-2026-0003.xml',
      },
    ],
  },
  {
    id: 'S4_SCANNED_LOW_CONFIDENCE',
    code: 'S4',
    titleVi: 'S4: Hóa đơn scan mờ/nghiêng cần kế toán rà soát OCR (< 85%)',
    subtitleVi: 'Ảnh scan tiếng Việt kích hoạt khoanh vàng Bounding-Box',
    descriptionVi: 'Tesseract OCR phát hiện vùng dữ liệu dưới ngưỡng 85%, đưa vào Workbench để kế toán chỉnh sửa.',
    expectedOutcomeVi: 'Trạng thái needs_review với các khung vàng Bounding-Box.',
    expectedStatus: 'needs_review',
    highlights: ['Tesseract vie+eng', 'OCR < 85%', 'Bounding-Box Zoom'],
    files: [
      {
        filename: 'INV-2026-0004-scan.png',
        mimeType: 'image/png',
        docType: 'invoice_image',
        descriptionVi: 'Ảnh scan hóa đơn độ tin cậy OCR thấp',
        downloadPath: '/showcase/scenarios/S4_SCANNED_LOW_CONFIDENCE/download/INV-2026-0004-scan.png',
      },
    ],
  },
  {
    id: 'S5_BEC_RISKY_MST',
    code: 'S5',
    titleVi: 'S5: Cảnh báo BEC đổi tài khoản & MST Watchlist / sai checksum',
    subtitleVi: 'Phát hiện MST sai mod-11, nằm trong Watchlist, thiếu <DSCKS> và STK lạ',
    descriptionVi: 'Ngăn chặn tấn công BEC và hóa đơn từ doanh nghiệp rủi ro.',
    expectedOutcomeVi: 'Cảnh báo CRITICAL: MST_CHECKSUM_INVALID, MST_WATCHLIST_HIT, BANK_ACCOUNT_CHANGED.',
    expectedStatus: 'fraud_flagged',
    highlights: ['BEC Shield', 'MST Checksum', 'Watchlist'],
    files: [
      {
        filename: 'INV-2026-0005-bec.xml',
        mimeType: 'application/xml',
        docType: 'invoice_xml',
        descriptionVi: 'Hóa đơn XML chứa dấu hiệu BEC và MST rủi ro',
        downloadPath: '/showcase/scenarios/S5_BEC_RISKY_MST/download/INV-2026-0005-bec.xml',
      },
    ],
  },
  {
    id: 'S6_SEMANTIC_BUNDLED_ZIP',
    code: 'S6',
    titleVi: 'S6: Bộ chứng từ ZIP song ngữ Việt-Anh khớp ngữ nghĩa AI',
    subtitleVi: 'Hóa đơn tiếng Anh đối chiếu tự động với PO/GRN tiếng Việt',
    descriptionVi: 'LangGraph Semantic Matcher ghép nối dòng hàng Việt-Anh và phân nhóm bộ chứng từ từ tệp ZIP.',
    expectedOutcomeVi: 'Khớp ngữ nghĩa và đề xuất duyệt.',
    expectedStatus: 'proposed_approval',
    highlights: ['ZIP Auto-Bundle', 'Bilingual Semantic AI', 'LangGraph'],
    files: [
      {
        filename: 'S6-bundle.zip',
        mimeType: 'application/zip',
        docType: 'supporting_doc',
        descriptionVi: 'Bộ chứng từ nén ZIP gồm XML + PDF song ngữ',
        downloadPath: '/showcase/scenarios/S6_SEMANTIC_BUNDLED_ZIP/download/S6-bundle.zip',
      },
    ],
  },
];

@Injectable()
export class HttpReconciliationAgentClient implements AgentClientPort {
  private readonly logger = new Logger(HttpReconciliationAgentClient.name);

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  private headers(): Record<string, string> {
    return {
      'content-type': 'application/json',
      ...(this.config.API_AGENT_SERVICE_SECRET
        ? { 'x-agent-internal-secret': this.config.API_AGENT_SERVICE_SECRET }
        : {}),
    };
  }

  private canFallback(): boolean {
    return process.env.NODE_ENV !== 'production';
  }

  async extractDocument(input: {
    filename: string;
    mimeType: string;
    docType: DocType;
    content: Buffer;
  }): Promise<ExtractDocumentOutput> {
    const url = new URL('/internal/v1/reconciliation/extract', this.config.API_AGENT_SERVICE_URL);
    try {
      const response = await fetch(url, {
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
      if (!response.ok) throw new Error(`Agent extract failed with ${response.status}`);
      const data = (await response.json()) as ExtractDocumentOutput;
      return {
        docType: data.docType ?? input.docType,
        extractionProvider: data.extractionProvider ?? 'agent-service',
        rawText: data.rawText ?? '',
        ocrFields: data.ocrFields ?? {},
        boundingBoxes: data.boundingBoxes ?? [],
        xmlParsedFields: data.xmlParsedFields ?? null,
        lineItems: data.lineItems ?? [],
        overallConfidence: typeof data.overallConfidence === 'number' ? data.overallConfidence : 1,
        warnings: data.warnings ?? [],
      };
    } catch (error) {
      if (!this.canFallback()) {
        this.logger.error({ event: 'agent_extract_failed' });
        throw new ServiceUnavailableException();
      }
      this.logger.warn({ event: 'agent_extract_local_fallback', reason: (error as Error).message });
      return this.extractLocallyFallback(input);
    }
  }

  async evaluateBundle(input: EvaluateBundleInput): Promise<EvaluateBundleOutput> {
    const url = new URL('/internal/v1/reconciliation/evaluate', this.config.API_AGENT_SERVICE_URL);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(this.config.API_AGENT_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Agent evaluate failed with ${response.status}`);
      const raw = (await response.json()) as Record<string, unknown>;
      if (input.requireAuthoritativeEvaluation && (!['proposed_approval', 'needs_review', 'discrepancy', 'fraud_flagged'].includes(String(raw.recommendedStatus)) ||
        !['matched', 'tolerance_pass', 'mismatch', 'fraud_blocked'].includes(String(raw.overallStatus)) || !raw.threeWaySummary ||
        !Array.isArray(raw.discrepancies) || !Array.isArray(raw.fraudFindings) || !Array.isArray(raw.semanticMatches))) throw new Error('Incomplete Agent evaluation');
      if (input.requireAuthoritativeEvaluation) {
        const summary = raw.threeWaySummary as Record<string, unknown>;
        const within = summary.withinTolerance === undefined ? (raw.discrepancies as Record<string, unknown>[]).every(item => item.withinTolerance === true) : summary.withinTolerance;
        threeWaySummarySchema.parse({ ...summary, withinTolerance: within, totalDeltaVnd: summary.totalDeltaVnd ?? summary.deltaTotalVnd, totalLinesCount: summary.totalLinesCount ?? summary.totalInvoiceLines });
        riskLevelSchema.parse(raw.riskLevel);
        fraudFlagSchema.array().parse(raw.fraudFindings);
        semanticMatchSchema.array().parse(raw.semanticMatches);
        if (!(raw.discrepancies as Record<string, unknown>[]).every(item => typeof item.withinTolerance === 'boolean' && typeof item.code === 'string' && typeof item.field === 'string') ||
          within === true && (typeof summary.invoiceTotalVnd !== 'number' || !Number.isFinite(summary.invoiceTotalVnd))) throw new Error('Incomplete Agent evidence');
      }
      const discrepancies = Array.isArray(raw.discrepancies)
        ? raw.discrepancies.map(item => normalizeDiscrepancy((item ?? {}) as Record<string, unknown>))
        : [];
      return {
        recommendedStatus: (raw.recommendedStatus as BundleStatus) ?? 'needs_review',
        overallStatus: (raw.overallStatus as OverallMatchStatus) ?? 'matched',
        riskLevel: (raw.riskLevel as RiskLevel) ?? 'low',
        threeWaySummary: normalizeThreeWaySummary(
          raw.threeWaySummary as Record<string, unknown> | undefined,
          discrepancies,
        ),
        discrepancies,
        fraudFindings: Array.isArray(raw.fraudFindings) ? (raw.fraudFindings as FraudFlag[]) : [],
        semanticMatches: Array.isArray(raw.semanticMatches) ? (raw.semanticMatches as SemanticMatch[]) : [],
        aiTriageSummary: String(raw.aiTriageSummary ?? ''),
        aiDraftClarification: String(raw.aiDraftClarification ?? ''),
        pipelineTrace: normalizePipelineTrace(raw.pipelineTrace),
      };
    } catch (error) {
      if (input.requireAuthoritativeEvaluation || !this.canFallback()) {
        this.logger.error({ event: 'agent_evaluate_failed' });
        throw new ServiceUnavailableException();
      }
      this.logger.warn({ event: 'agent_evaluate_local_fallback', reason: (error as Error).message });
      return this.evaluateLocallyFallback(input);
    }
  }

  async getShowcaseScenarios(): Promise<ShowcaseScenario[]> {
    const url = new URL('/internal/v1/showcase/scenarios', this.config.API_AGENT_SERVICE_URL);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: this.headers(),
        signal: AbortSignal.timeout(this.config.API_AGENT_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Agent scenarios failed with ${response.status}`);
      const list = (await response.json()) as Array<{
        id: string;
        code: string;
        titleVi: string;
        subtitleVi: string;
        descriptionVi: string;
        expectedOutcomeVi: string;
        highlightTags?: string[];
        files?: Array<{ filename: string; docType: string; mimeType: string; sizeBytes?: number }>;
      }>;
      return list.map(item => ({
        id: item.id,
        code: item.code,
        titleVi: item.titleVi,
        subtitleVi: item.subtitleVi,
        descriptionVi: item.descriptionVi,
        expectedOutcomeVi: item.expectedOutcomeVi,
        expectedStatus: SCENARIO_EXPECTED_STATUS[item.id] ?? 'needs_review',
        highlights: item.highlightTags ?? [],
        files: (item.files ?? []).map(file => ({
          filename: file.filename,
          mimeType: file.mimeType,
          docType: file.docType,
          descriptionVi: `${file.filename} (${file.docType})`,
          downloadPath: `/showcase/scenarios/${encodeURIComponent(item.id)}/download/${encodeURIComponent(file.filename)}`,
        })),
      }));
    } catch (error) {
      if (!this.canFallback()) throw new ServiceUnavailableException();
      this.logger.warn({ event: 'agent_scenarios_local_fallback', reason: (error as Error).message });
      return FALLBACK_SCENARIOS;
    }
  }

  async downloadShowcaseFile(scenarioId: string, filename: string) {
    const url = new URL(
      `/internal/v1/showcase/scenarios/${encodeURIComponent(scenarioId)}/download/${encodeURIComponent(filename)}`,
      this.config.API_AGENT_SERVICE_URL,
    );
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: this.headers(),
        signal: AbortSignal.timeout(this.config.API_AGENT_TIMEOUT_MS),
      });
      if (response.status === 404) return undefined;
      if (!response.ok) throw new Error(`Agent download failed with ${response.status}`);
      const content = Buffer.from(await response.arrayBuffer());
      return {
        filename,
        mimeType: response.headers.get('content-type') ?? 'application/octet-stream',
        content,
      };
    } catch (error) {
      if (!this.canFallback()) throw new ServiceUnavailableException();
      this.logger.warn({ event: 'agent_download_local_fallback', reason: (error as Error).message });
      const scenario = FALLBACK_SCENARIOS.find(item => item.id === scenarioId);
      const file = scenario?.files.find(item => item.filename === filename);
      if (!file) return undefined;
      const sampleXml = `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHHDon>1C26TAA</KHHDon><SHDon>INV-2026-0001</SHDon><NLap>2026-12-10</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Công ty TNHH Văn Phòng Phẩm Thông Xanh</Ten><MST>0312456783</MST><STKNHang>19034567890011</STKNHang></NBan><TToan><TgTCThue>20500000</TgTCThue><TgTThue>2050000</TgTThue><TgTTTBSo>22550000</TgTTTBSo></TToan></NDHDon></DLHDon><DSCKS><Signature><SignatureValue>DEMO</SignatureValue></Signature></DSCKS></HDon>`;
      return {
        filename: file.filename,
        mimeType: file.mimeType,
        content: Buffer.from(sampleXml, 'utf8'),
      };
    }
  }

  private extractLocallyFallback(input: {
    filename: string;
    mimeType: string;
    docType: DocType;
    content: Buffer;
  }): ExtractDocumentOutput {
    const text = input.content.toString('utf8');
    if (input.docType === 'invoice_xml' || text.includes('<HDon')) {
      const xmlParsedFields = parseNd123XmlFallback(text);
      const lineItems: ExtractedLineItemInput[] = xmlParsedFields.lineItems.map(line => ({
        ...line,
        confidence: 1,
      }));
      return {
        docType: input.docType,
        extractionProvider: 'local_xml_fallback',
        rawText: text.slice(0, 4000),
        ocrFields: {
          invoiceNumber: xmlParsedFields.invoiceNumber,
          invoiceSeries: xmlParsedFields.invoiceSeries,
          issueDate: xmlParsedFields.issueDate,
          sellerTaxCode: xmlParsedFields.sellerTaxCode,
          sellerBankAccount: xmlParsedFields.sellerBankAccount,
          subtotalVnd: xmlParsedFields.subtotalVnd,
          vatAmountVnd: xmlParsedFields.vatAmountVnd,
          totalVnd: xmlParsedFields.totalVnd,
        },
        boundingBoxes: [],
        xmlParsedFields,
        lineItems,
        overallConfidence: 1,
        warnings: [],
      };
    }

    // Parse simple JSON/text metadata embedded in test PDFs/images when agent-service is offline
    const invNoMatch = /(?:Số hóa đơn|Invoice\s*No)[:\s]*([A-Z0-9-]+)/i.exec(text);
    const totalMatch = /(?:Tổng cộng[^0-9]*|totalVnd[:\s]*)([\d.,]+)/i.exec(text);
    const mstMatch = /(?:MST|Tax\s*Code)[:\s]*(\d{10}(?:-\d{3})?)/i.exec(text);
    const bankMatch = /(?:Số tài khoản|STK)[:\s]*([A-Za-z0-9]+)/i.exec(text);
    const isLowConf = input.filename.toLowerCase().includes('scan') || text.includes('SCAN');
    const confidence = isLowConf ? 0.72 : 0.95;
    const totalVnd = totalMatch ? parseIntOr(totalMatch[1], 0) : 0;

    const boxes: OcrBoundingBox[] = totalVnd > 0 || isLowConf
      ? [
          {
            id: 'box-total',
            fieldKey: 'totalVnd',
            page: 1,
            text: String(totalVnd || '29700000'),
            bbox: [0.1, 0.75, 0.35, 0.05],
            confidence,
            needsReview: confidence < 0.85,
          },
        ]
      : [];

    return {
      docType: input.docType,
      extractionProvider: 'local_deterministic_fallback',
      rawText: text.slice(0, 2000),
      ocrFields: {
        ...(invNoMatch ? { invoiceNumber: invNoMatch[1] } : {}),
        ...(mstMatch ? { sellerTaxCode: mstMatch[1] } : {}),
        ...(bankMatch ? { sellerBankAccount: bankMatch[1] } : {}),
        ...(totalVnd > 0 ? { totalVnd } : {}),
      },
      boundingBoxes: boxes,
      xmlParsedFields: null,
      lineItems: [],
      overallConfidence: confidence,
      warnings: [],
    };
  }

  private evaluateLocallyFallback(input: EvaluateBundleInput): EvaluateBundleOutput {
    const xmlDoc = input.documents.find(doc => doc.docType === 'invoice_xml' && doc.xmlParsedFields);
    const visualDocs = input.documents.filter(
      doc => doc.docType === 'invoice_pdf' || doc.docType === 'invoice_image',
    );
    const primaryDoc = xmlDoc ?? visualDocs[0] ?? input.documents[0];
    const primaryFields: Record<string, unknown> = {
      ...(primaryDoc?.xmlParsedFields ?? {}),
      ...(primaryDoc?.ocrFields ?? {}),
      ...(primaryDoc?.editedFields ?? {}),
    };
    const primaryLines: ExtractedLineItemInput[] =
      (Array.isArray(primaryDoc?.editedFields?.lineItems) &&
      (primaryDoc.editedFields.lineItems as ExtractedLineItemInput[]).length > 0
        ? (primaryDoc.editedFields.lineItems as ExtractedLineItemInput[])
        : undefined) ??
      primaryDoc?.lineItems ??
      primaryDoc?.xmlParsedFields?.lineItems.map(line => ({ ...line, confidence: 1 })) ??
      [];

    const fraudFindings: FraudFlag[] = [];
    const discrepancies: DiscrepancyItem[] = [];

    // 1. XML vs visual tamper
    if (xmlDoc?.xmlParsedFields) {
      for (const vdoc of visualDocs) {
        const vTotal = Number((vdoc.editedFields.totalVnd ?? vdoc.ocrFields.totalVnd) ?? 0);
        const vBank = String((vdoc.editedFields.sellerBankAccount ?? vdoc.ocrFields.sellerBankAccount) ?? '').trim();
        if (vTotal > 0 && xmlDoc.xmlParsedFields.totalVnd && Math.abs(vTotal - xmlDoc.xmlParsedFields.totalVnd) > 2) {
          fraudFindings.push({
            code: 'XML_PDF_TAMPER',
            severity: 'critical',
            titleVi: 'Phát hiện chỉnh sửa giữa bản PDF/ảnh và XML hóa đơn gốc',
            detailVi: `Tổng tiền bản thể hiện (${vTotal}) khác XML gốc (${xmlDoc.xmlParsedFields.totalVnd}).`,
            evidence: { document: vdoc.filename, xmlTotal: xmlDoc.xmlParsedFields.totalVnd, visualTotal: vTotal },
          });
        } else if (vBank && xmlDoc.xmlParsedFields.sellerBankAccount && vBank !== xmlDoc.xmlParsedFields.sellerBankAccount) {
          fraudFindings.push({
            code: 'XML_PDF_TAMPER',
            severity: 'critical',
            titleVi: 'Phát hiện chỉnh sửa giữa bản PDF/ảnh và XML hóa đơn gốc',
            detailVi: `Số tài khoản trên PDF (${vBank}) khác XML gốc (${xmlDoc.xmlParsedFields.sellerBankAccount}).`,
            evidence: { document: vdoc.filename },
          });
        }
      }
      if (!xmlDoc.xmlParsedFields.hasDigitalSignature || !xmlDoc.xmlParsedFields.signatureValid) {
        fraudFindings.push({
          code: 'MISSING_DIGITAL_SIGNATURE',
          severity: 'high',
          titleVi: 'Hóa đơn XML thiếu hoặc không hợp lệ chữ ký số <DSCKS>',
          detailVi: 'XML hóa đơn không có thẻ chữ ký số hợp lệ.',
          evidence: { document: xmlDoc.filename },
        });
      }
      if (!xmlDoc.xmlParsedFields.vatFormulaValid) {
        fraudFindings.push({
          code: 'VAT_FORMULA_MISMATCH',
          severity: 'high',
          titleVi: 'Sai lệch công thức tính thuế GTGT',
          detailVi: 'Công thức tiền hàng + VAT != tổng thanh toán.',
          evidence: {},
        });
      }
    }

    // 2. MST checksum & Watchlist
    const mst = normalizeMst(String(primaryFields.vendorTaxCode ?? primaryFields.sellerTaxCode ?? ''));
    if (mst) {
      if (!validateVnMst(mst)) {
        fraudFindings.push({
          code: 'MST_CHECKSUM_INVALID',
          severity: 'high',
          titleVi: 'Mã số thuế (MST) không hợp lệ theo chuẩn kiểm tra Bộ Tài chính',
          detailVi: `MST '${mst}' không hợp lệ mod-11.`,
          evidence: { taxCode: mst },
        });
      }
      const baseMst = mst.split('-')[0];
      const watch = input.mstWatchlist.find(entry => {
        const clean = normalizeMst(entry.taxCode);
        return clean === mst || clean.split('-')[0] === baseMst;
      });
      if (watch) {
        fraudFindings.push({
          code: 'MST_WATCHLIST_HIT',
          severity: watch.riskLevel,
          titleVi: 'MST nằm trong danh sách cảnh báo rủi ro (Watchlist)',
          detailVi: `MST '${mst}' thuộc Watchlist: ${watch.reason}`,
          evidence: { taxCode: mst, riskLevel: watch.riskLevel },
        });
      }
    }

    // 3. Bank account shield
    const bankAcc = String(primaryFields.sellerBankAccount ?? '').replace(/[\s-]+/g, '').toUpperCase();
    const verified = input.verifiedBankAccounts.filter(b => b.isVerified);
    if (bankAcc && verified.length > 0) {
      const known = new Set(verified.map(b => b.accountNumber.replace(/[\s-]+/g, '').toUpperCase()));
      if (!known.has(bankAcc)) {
        fraudFindings.push({
          code: 'BANK_ACCOUNT_CHANGED',
          severity: 'critical',
          titleVi: 'Cảnh báo BEC: Số tài khoản thụ hưởng khác danh sách đã xác minh',
          detailVi: `STK '${primaryFields.sellerBankAccount}' chưa được xác minh.`,
          evidence: { invoiceBankAccount: primaryFields.sellerBankAccount },
        });
      }
    }

    // 4. Duplicate check
    const invSeries = String(primaryFields.invoiceSeries ?? '').trim();
    const invNo = String(primaryFields.invoiceNumber ?? '').trim();
    const invKey = mst && invNo ? `${mst}|${invSeries}|${invNo}` : '';
    const dupHash = input.documents.some(d => input.existingDocHashes.includes(d.sha256));
    if ((invKey && input.existingInvoiceKeys.includes(invKey)) || dupHash) {
      fraudFindings.push({
        code: 'DUPLICATE_INVOICE',
        severity: 'high',
        titleVi: 'Phát hiện hóa đơn trùng lặp trong hệ thống',
        detailVi: `Hóa đơn ${invNo} hoặc tệp trùng SHA-256 đã tồn tại.`,
        evidence: { invoiceKey: invKey },
      });
    }

    // 5. Semantic & 3-Way Match
    const po = input.purchaseOrder;
    const grn = input.grn;
    const semanticMatches: SemanticMatch[] = [];
    if (po) {
      for (const line of primaryLines) {
        const poLine = po.lineItems.find(p => p.lineNo === line.lineNo) ?? po.lineItems[0];
        const grnLine = grn?.lineItems.find(g => g.poLineItemId === poLine?.id || g.lineNo === poLine?.lineNo);
        if (poLine) {
          semanticMatches.push({
            invoiceLineNo: line.lineNo,
            poLineId: poLine.id,
            poLineNo: poLine.lineNo,
            grnLineId: grnLine?.id ?? null,
            similarityScore: 0.92,
            status: 'matched',
            explanationVi: `Khớp dòng PO #${poLine.lineNo}`,
          });
          if (grnLine && line.quantity > grnLine.receivedQty * (1 + input.tolerancePolicy.qtyTolerancePct / 100)) {
            discrepancies.push({
              code: 'QTY_EXCEEDS_GRN',
              severity: 'high',
              field: `lineItems[${line.lineNo}].quantity`,
              poValue: String(poLine.quantity),
              grnValue: String(grnLine.receivedQty),
              invoiceValue: String(line.quantity),
              deltaVnd: Math.round((line.quantity - grnLine.receivedQty) * line.unitPriceVnd),
              withinTolerance: false,
              messageVi: `Dòng #${line.lineNo}: SL hóa đơn (${line.quantity}) vượt quá GRN (${grnLine.receivedQty}).`,
            });
          }
          if (line.unitPriceVnd !== poLine.unitPriceVnd) {
            const pct = poLine.unitPriceVnd > 0
              ? Math.abs(line.unitPriceVnd - poLine.unitPriceVnd) / poLine.unitPriceVnd
              : 1;
            const within = pct <= input.tolerancePolicy.priceTolerancePct / 100;
            discrepancies.push({
              code: 'UNIT_PRICE_MISMATCH',
              severity: within ? 'low' : 'high',
              field: `lineItems[${line.lineNo}].unitPriceVnd`,
              poValue: String(poLine.unitPriceVnd),
              grnValue: grnLine ? String(grnLine.receivedQty) : null,
              invoiceValue: String(line.unitPriceVnd),
              deltaVnd: Math.round((line.unitPriceVnd - poLine.unitPriceVnd) * line.quantity),
              withinTolerance: within,
              messageVi: `Dòng #${line.lineNo}: Đơn giá hóa đơn ${line.unitPriceVnd} lệch PO ${poLine.unitPriceVnd}.`,
            });
          }
        }
      }

      const invTotal = Number(primaryFields.totalVnd ?? 0);
      if (invTotal > 0 && invTotal !== po.totalVnd) {
        const delta = invTotal - po.totalVnd;
        const within = Math.abs(delta) <= input.tolerancePolicy.amountToleranceVnd;
        discrepancies.push({
          code: 'TOTAL_AMOUNT_MISMATCH',
          severity: within ? 'low' : 'high',
          field: 'totalVnd',
          poValue: String(po.totalVnd),
          grnValue: null,
          invoiceValue: String(invTotal),
          deltaVnd: delta,
          withinTolerance: within,
          messageVi: `Tổng tiền hóa đơn (${invTotal}) lệch PO (${po.totalVnd}).`,
        });
      }
    }

    const hasLowConf = input.documents.some(doc => {
      const confirmed = new Set(doc.confirmedReviewKeys ?? []);
      if (doc.requiredReviewKeys) return doc.requiredReviewKeys.some(key => !confirmed.has(key));
      return doc.docType !== 'invoice_xml' && doc.boundingBoxes.some(b => b.confidence < (input.tolerancePolicy.ocrRequiredThreshold ?? 85) / 100 && !confirmed.has(b.fieldKey));
    });
    const hasBlockingDisc = discrepancies.some(d => !d.withinTolerance);
    const hasTolDisc = discrepancies.some(d => d.withinTolerance);

    let recommendedStatus: BundleStatus = 'proposed_approval';
    let overallStatus: OverallMatchStatus = hasTolDisc ? 'tolerance_pass' : 'matched';
    let riskLevel: RiskLevel = 'low';

    if (fraudFindings.length > 0) {
      recommendedStatus = 'fraud_flagged';
      overallStatus = 'fraud_blocked';
      riskLevel = fraudFindings.some(f => f.severity === 'critical') ? 'critical' : 'high';
    } else if (hasBlockingDisc) {
      recommendedStatus = 'discrepancy';
      overallStatus = 'mismatch';
      riskLevel = 'high';
    } else if (hasLowConf) {
      recommendedStatus = 'needs_review';
      riskLevel = 'medium';
    }

    const invTotal = Number(primaryFields.totalVnd ?? 0);
    return {
      recommendedStatus,
      overallStatus,
      riskLevel,
      threeWaySummary: {
        poMatched: Boolean(po),
        grnMatched: Boolean(grn),
        poTotalVnd: po?.totalVnd ?? null,
        invoiceSubtotalVnd: typeof primaryFields.subtotalVnd === 'number' ? primaryFields.subtotalVnd : null,
        invoiceVatVnd: typeof primaryFields.vatAmountVnd === 'number' ? primaryFields.vatAmountVnd : null,
        invoiceTotalVnd: invTotal || null,
        totalDeltaVnd: po && invTotal ? invTotal - po.totalVnd : 0,
        withinTolerance: !hasBlockingDisc,
        matchedLinesCount: semanticMatches.length,
        totalLinesCount: primaryLines.length,
      },
      discrepancies,
      fraudFindings,
      semanticMatches,
      aiTriageSummary:
        fraudFindings.length > 0
          ? `Phát hiện ${fraudFindings.length} cảnh báo gian lận.`
          : hasBlockingDisc
            ? `Phát hiện ${discrepancies.filter(d => !d.withinTolerance).length} sai lệch vượt dung sai.`
            : hasLowConf
              ? 'Cần kế toán rà soát OCR.'
              : 'Khớp 3 chiều hợp lệ.',
      aiDraftClarification:
        fraudFindings.length > 0 || hasBlockingDisc
          ? 'Kính gửi Quý Nhà cung cấp, vui lòng kiểm tra lại chứng từ và phản hồi.'
          : '',
      pipelineTrace: [
        {
          step: 'local_deterministic_evaluator',
          status: fraudFindings.length > 0 || hasBlockingDisc ? 'warning' : 'ok',
          durationMs: 2,
          detail: 'Đánh giá 3 chiều và Fraud Shield (fallback cục bộ).',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
}
