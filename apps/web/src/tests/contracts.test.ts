import { describe, expect, it } from 'vitest';
import {
  accountSessionSchema,
  changePasswordSchema,
  credentialsSchema,
  dashboardSummarySchema,
  dateTimeSchema,
  demoSampleDescriptorSchema,
  expenseDecisionSchema,
  forgotPasswordRequestSchema,
  fraudAlertsResponseSchema,
  fraudFlagSchema,
  idSchema,
  invoiceExtractedFieldsSchema,
  invoicePrecheckResponseSchema,
  notificationTypeSchema,
  organizationSchema,
  preferencesSchema,
  reportsSummaryResponseSchema,
  resetPasswordWithTokenSchema,
  resetUserPasswordSchema,
  sidebarCountsResponseSchema,
  updateOrganizationSchema,
  utcDateTimeSchema,
  vendorPortalResponseSchema,
  verifyResetCodeSchema,
} from '@verune/contracts';

describe('Verune Single-Enterprise Expense & Invoice OCR contracts', () => {
  it('validates organization, password management, accountSessionSchema, and preferencesSchema', () => {
    expect(
      organizationSchema.safeParse({
        id: '22345678-1234-1234-1234-123456789abc',
        name: 'Công ty TNHH Verune Việt Nam',
        taxCode: '0312345678',
        status: 'active',
        createdAt: '2026-12-19T08:00:00Z',
      }).success,
    ).toBe(true);

    expect(
      updateOrganizationSchema.safeParse({
        name: 'Công ty A',
        taxCode: 'INVALID-MST',
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'OldPassword123',
        newPassword: 'NewStrongPassword@2026',
      }).success,
    ).toBe(true);

    expect(
      resetUserPasswordSchema.safeParse({
        newPassword: 'short',
      }).success,
    ).toBe(false);

    expect(
      accountSessionSchema.safeParse({
        authenticated: true,
        account: {
          id: '12345678-1234-1234-1234-123456789abc',
          email: 'maker@verune.vn',
          fullName: 'Trần Kế Toán',
          role: 'accountant',
          organizationId: '22345678-1234-1234-1234-123456789abc',
          organizationName: 'Verune Corp',
          vendorId: null,
        },
        csrfToken: 'a'.repeat(64),
      }).success,
    ).toBe(true);

    expect(preferencesSchema.parse({}).ocrConfidenceThreshold).toBe(85);
    expect(preferencesSchema.parse({}).locale).toBe('vi');
  });

  it('validates 8 extracted invoice fields, fraud flags, expense decisions, dashboard summary & demo samples', () => {
    expect(
      invoiceExtractedFieldsSchema.safeParse({
        invoiceNumber: '0000123',
        invoiceSeries: '1C26TAA',
        issueDate: '2026-12-20',
        sellerTaxCode: '0312345678',
        buyerTaxCode: '0109998888',
        subtotalVnd: 10_000_000,
        vatAmountVnd: 1_000_000,
        totalVnd: 11_000_000,
      }).success,
    ).toBe(true);

    expect(
      fraudFlagSchema.safeParse({
        code: 'MST_WATCHLIST_HIT',
        severity: 'critical',
        titleVi: 'MST nằm trong danh sách cảnh báo',
        detailVi: 'MST 0312345679 thuộc danh sách rủi ro cao.',
      }).success,
    ).toBe(true);

    expect(expenseDecisionSchema.safeParse({ decision: 'approved', reason: '' }).success).toBe(true);
    expect(expenseDecisionSchema.safeParse({ decision: 'rejected', reason: 'Thiếu chữ ký số' }).success).toBe(true);

    for (const nType of [
      'EXPENSE_ASSIGNED',
      'INVOICE_UPLOADED',
      'EXTRACTION_COMPLETED',
      'EXTRACTION_FAILED',
      'EXPENSE_DECIDED',
      'PASSWORD_RESET_REQUESTED',
    ]) {
      expect(notificationTypeSchema.safeParse(nType).success).toBe(true);
    }
    expect(notificationTypeSchema.safeParse('UNKNOWN_EVENT').success).toBe(false);

    expect(forgotPasswordRequestSchema.safeParse({ email: '  User@Verune.VN ' }).success).toBe(true);
    expect(verifyResetCodeSchema.safeParse({ email: 'user@verune.vn', code: '123456' }).success).toBe(true);
    expect(verifyResetCodeSchema.safeParse({ email: 'user@verune.vn', code: '12345' }).success).toBe(false);
    expect(verifyResetCodeSchema.safeParse({ email: 'user@verune.vn', code: '12ab56' }).success).toBe(false);
    expect(
      resetPasswordWithTokenSchema.safeParse({
        email: 'user@verune.vn',
        resetToken: 'a'.repeat(64),
        newPassword: 'NewStrongPassword@2026',
      }).success,
    ).toBe(true);
    expect(
      resetPasswordWithTokenSchema.safeParse({
        email: 'user@verune.vn',
        resetToken: 'short-token',
        newPassword: 'NewStrongPassword@2026',
      }).success,
    ).toBe(false);

    expect(
      sidebarCountsResponseSchema.safeParse({
        reviewQueueCount: 2,
        fraudAlertCount: 1,
        vendorActionCount: 0,
        unreadNotifications: 4,
      }).success,
    ).toBe(true);

    expect(
      fraudAlertsResponseSchema.safeParse({
        items: [],
        counts: { total: 0, critical: 0, high: 0, medium: 0, low: 0 },
      }).success,
    ).toBe(true);

    expect(
      reportsSummaryResponseSchema.safeParse({
        period: { from: null, to: null },
        totals: {
          expenseCount: 0,
          approvedCount: 0,
          pendingCount: 0,
          matchedRatePct: 0,
          fraudCount: 0,
          subtotalVnd: 0,
          vatVnd: 0,
          totalVnd: 0,
        },
        byVendor: [],
        vatRegister: [],
      }).success,
    ).toBe(true);

    expect(
      vendorPortalResponseSchema.safeParse({
        vendor: null,
        kpis: {
          totalAssigned: 0,
          urgentActionCount: 0,
          processingCount: 0,
          approvedCount: 0,
          approvedTotalVnd: 0,
          pendingTotalVnd: 0,
          firstPassRatePct: 100,
        },
        urgentExpenses: [],
        invoiceHistory: [],
      }).success,
    ).toBe(true);

    expect(
      invoicePrecheckResponseSchema.safeParse({
        filename: 'test.xml',
        extractionProvider: 'xml_parser',
        hasDigitalSignature: true,
        extractedFields: {
          invoiceNumber: '001',
          invoiceSeries: '1C26',
          issueDate: '2026-12-25',
          sellerTaxCode: '0312456782',
          buyerTaxCode: '0109998888',
          subtotalVnd: 1000000,
          vatAmountVnd: 100000,
          totalVnd: 1100000,
        },
        matchStatus: 'matched',
        mismatchReasons: [],
        fraudFindings: [],
        withinTolerance: true,
        deltaTotalVnd: 0,
      }).success,
    ).toBe(true);

    expect(
      dashboardSummarySchema.safeParse({
        totalExpenses: 3,
        pendingReview: 1,
        approvedCount: 1,
        matchedRatePct: 66.7,
        fraudAlertCount: 1,
        totalExpectedVnd: 55_000_000,
        statusCounts: { approved: 1, mismatch: 1, assigned: 1 },
        activityDays: [{ date: '2026-12-24', count: 2 }],
        actionableExpenses: [],
      }).success,
    ).toBe(true);

    expect(
      demoSampleDescriptorSchema.safeParse({
        id: 'SAMPLE_CLEAN_XML',
        titleVi: 'Hóa đơn XML NĐ123 khớp chuẩn',
        subtitleVi: 'XML đầy đủ chữ ký số',
        category: 'clean',
        filename: 'sample-clean.xml',
        mimeType: 'application/xml',
        expectedSubtotalVnd: 10_000_000,
        expectedVatVnd: 1_000_000,
        expectedTotalVnd: 11_000_000,
        vendorTaxCode: '0101243150',
        buyerTaxCode: '0109998888',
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
    expect(credentialsSchema.parse({ email: '  Admin@EXAMPLE.COM  ', password: 'x'.repeat(12) }).email).toBe(
      'admin@example.com',
    );
    expect(credentialsSchema.safeParse({ email: 'a@example.com', password: 'x'.repeat(12), extra: true }).success).toBe(
      false,
    );
  });
});
