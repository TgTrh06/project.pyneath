import { describe, expect, it } from 'vitest';
import {
  accountSessionSchema,
  checkerDecisionSchema,
  credentialsSchema,
  dateTimeSchema,
  fraudFlagSchema,
  idSchema,
  ocrBoundingBoxSchema,
  ocrFieldEditSchema,
  preferencesSchema,
  reconciliationSseEventSchema,
  registerOrgAdminSchema,
  showcaseScenarioSchema,
  utcDateTimeSchema,
  xmlParsedFieldsSchema,
} from '@pyneath/contracts';

describe('Pyneath B2B Invoice Reconciliation contracts', () => {
  it('validates registerOrgAdminSchema, accountSessionSchema, and preferencesSchema', () => {
    expect(
      registerOrgAdminSchema.safeParse({
        organizationName: 'Công ty TNHH Pyneath Việt Nam',
        taxCode: '0312345678',
        fullName: 'Nguyễn Minh Anh',
        email: 'admin@pyneath.vn',
        password: 'StrongPassword123!',
      }).success,
    ).toBe(true);

    expect(
      registerOrgAdminSchema.safeParse({
        organizationName: 'Công ty A',
        taxCode: 'INVALID-MST',
        fullName: 'Nguyễn Văn A',
        email: 'admin@pyneath.vn',
        password: 'StrongPassword123!',
      }).success,
    ).toBe(false);

    expect(
      accountSessionSchema.safeParse({
        authenticated: true,
        account: {
          id: '12345678-1234-1234-1234-123456789abc',
          email: 'maker@pyneath.vn',
          fullName: 'Trần Kế Toán',
          role: 'accountant',
          organizationId: '22345678-1234-1234-1234-123456789abc',
          organizationName: 'Pyneath Corp',
          vendorId: null,
        },
        csrfToken: 'a'.repeat(64),
      }).success,
    ).toBe(true);

    expect(preferencesSchema.parse({}).ocrConfidenceThreshold).toBe(85);
    expect(preferencesSchema.parse({}).locale).toBe('vi');
  });

  it('validates OCR bounding boxes, XML parsed fields, fraud flags, OCR edits, Checker decisions, Showcase & SSE', () => {
    expect(
      ocrBoundingBoxSchema.safeParse({
        id: 'box-1',
        fieldKey: 'totalVnd',
        page: 1,
        text: '11.000.000',
        bbox: [0.6, 0.72, 0.2, 0.04],
        confidence: 0.71,
        needsReview: true,
      }).success,
    ).toBe(true);

    expect(
      xmlParsedFieldsSchema.safeParse({
        invoiceNumber: '0000123',
        invoiceSeries: '1C26TAA',
        sellerTaxCode: '0312345678',
        subtotalVnd: 10_000_000,
        vatRate: 10,
        vatAmountVnd: 1_000_000,
        totalVnd: 11_000_000,
        hasDigitalSignature: true,
        signatureValid: true,
        vatFormulaValid: true,
        lineItems: [
          {
            lineNo: 1,
            description: 'Máy chủ Dell PowerEdge',
            quantity: 1,
            unitPriceVnd: 10_000_000,
            vatRate: 10,
            vatAmountVnd: 1_000_000,
            lineTotalVnd: 10_000_000,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      fraudFlagSchema.safeParse({
        code: 'XML_PDF_TAMPER',
        severity: 'critical',
        titleVi: 'Phát hiện chỉnh sửa PDF so với XML',
        detailVi: 'Tổng tiền trên PDF khác 2.000.000 VND so với XML có chữ ký số.',
      }).success,
    ).toBe(true);

    expect(ocrFieldEditSchema.safeParse({}).success).toBe(false);
    expect(ocrFieldEditSchema.safeParse({ totalVnd: 11_000_000 }).success).toBe(true);

    expect(checkerDecisionSchema.safeParse({ decision: 'approve', reason: '' }).success).toBe(true);
    expect(checkerDecisionSchema.safeParse({ decision: 'reject', reason: 'abc' }).success).toBe(false);
    expect(checkerDecisionSchema.safeParse({ decision: 'override', reason: 'Đã xác nhận biên bản giao nhận bổ sung' }).success).toBe(true);

    expect(
      reconciliationSseEventSchema.safeParse({
        type: 'stage',
        bundleId: '12345678-1234-1234-1234-123456789abc',
        stage: 'extract_normalize',
        messageVi: 'Đang trích xuất XML & OCR...',
        timestamp: '2026-12-19T08:00:00Z',
      }).success,
    ).toBe(true);

    expect(
      showcaseScenarioSchema.safeParse({
        id: 'S1_CLEAN_MATCH',
        code: 'S1',
        titleVi: 'Khớp 3 chiều hoàn hảo',
        subtitleVi: 'XML NĐ123 + Vector PDF + PO + GRN',
        descriptionVi: 'Kịch bản mẫu khớp hoàn toàn.',
        expectedOutcomeVi: 'Chờ Maker đề xuất phê duyệt',
        expectedStatus: 'needs_review',
        highlights: ['XML hợp lệ'],
        files: [
          {
            filename: 'S1_invoice.xml',
            mimeType: 'application/xml',
            docType: 'invoice_xml',
            descriptionVi: 'Hóa đơn XML mẫu',
            downloadPath: '/showcase/scenarios/S1_CLEAN_MATCH/download/S1_invoice.xml',
          },
        ],
      }).success,
    ).toBe(true);
  });
});

describe('Zod 4 wire compatibility', () => {
  it('preserves UUID formats', () => {
    for (const id of ['12345678-1234-1234-1234-123456789abc', '00000000-0000-0000-0000-000000000000']) {
      expect(idSchema.safeParse(id).success).toBe(true);
    }
    expect(idSchema.safeParse('not-an-id').success).toBe(false);
  });

  it('preserves datetime validation and strict credentials', () => {
    expect(dateTimeSchema.safeParse('2026-12-19T10:20:30+0700').success).toBe(true);
    expect(utcDateTimeSchema.safeParse('2026-12-19T10:20Z').success).toBe(true);
    expect(credentialsSchema.parse({ email: '  Admin@EXAMPLE.COM  ', password: 'x'.repeat(12) }).email).toBe('admin@example.com');
    expect(credentialsSchema.safeParse({ email: 'a@example.com', password: 'x'.repeat(12), extra: true }).success).toBe(false);
  });
});
