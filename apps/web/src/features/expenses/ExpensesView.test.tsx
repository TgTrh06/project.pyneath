import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider, FileDropzone } from '../../shared/components/ui';
import {
  getExtractionJobStatusLabel,
  getFraudCodeLabel,
  getMismatchReasonMessage,
  setLocale,
} from '../../shared/i18n';
import { ExpensesListPage } from './ExpensesListPage';
import { FraudCenterPage } from './FraudCenterPage';
import { GuidePage } from './GuidePage';
import { InvoiceDocumentViewer } from './InvoiceDocumentViewer';
import { NotificationsInboxPage } from './NotificationsInboxPage';
import { OverviewPage } from './OverviewPage';
import { ReportsPage } from './ReportsPage';
import { ReviewQueuePage } from './ReviewQueuePage';
import { VendorPortalPage } from './VendorPortalPage';
import { VendorQuickSubmitPage } from './VendorQuickSubmitPage';
import { VendorStatementsPage } from './VendorStatementsPage';

const adminSession: AuthSession = {
  subject: '12345678-1234-4234-8234-123456789abc',
  email: 'admin@verune.vn',
  fullName: 'Quản trị viên',
  role: 'admin',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Corp',
  vendorId: null,
};

const vendorSession: AuthSession = {
  subject: '32345678-1234-4234-8234-123456789abc',
  email: 'vendor@verune.vn',
  fullName: 'Nhà cung cấp',
  role: 'vendor',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Corp',
  vendorId: '42345678-1234-4234-8234-123456789abc',
};

describe('ExpensesListPage & OverviewPage', () => {
  afterEach(() => {
    setLocale('vi');
  });

  it('renders expense management header and create button for admin/accountant', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <ExpensesListPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Chi phí &amp; Hóa đơn');
    expect(html).toContain('data-testid="create-expense-btn"');
  });

  it('hides create button for vendor role', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <ExpensesListPage session={vendorSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Hóa đơn của nhà cung cấp');
    expect(html).not.toContain('data-testid="create-expense-btn"');
  });

  it('renders Buyer AP overview KPI strip, disbursement progress, vendor payables and dual-tab queue', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <OverviewPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tổng quan chi trả &amp; đối chiếu');
    expect(html).toContain('data-testid="overview-kpi-strip"');
    expect(html).toContain('Tiến độ giải ngân &amp; Chứng từ đầu vào');
    expect(html).toContain('Công nợ phải trả theo NCC');
    expect(html).toContain('Cần duyệt chi &amp; Rà soát');
    expect(html).toContain('Chờ NCC gửi hóa đơn đầu vào');
    expect(html).not.toContain('Hoạt động đối chiếu 12 tuần gần nhất');
  });

  it('renders expanded Accountant/Admin & Vendor modules cleanly', () => {
    const reviewHtml = renderToStaticMarkup(
      <ReviewQueuePage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(reviewHtml).toContain('Hàng đợi rà soát &amp; đối chiếu');

    const fraudHtml = renderToStaticMarkup(
      <FraudCenterPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(fraudHtml).toContain('Trung tâm Fraud Shield &amp; Rủi ro');

    const reportsHtml = renderToStaticMarkup(
      <ReportsPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(reportsHtml).toContain('Báo cáo &amp; Bảng kê hóa đơn GTGT');
    expect(reportsHtml).toContain('data-testid="export-xlsx-btn"');
    expect(reportsHtml).toContain('Tuổi nợ AP Aging');
    expect(reportsHtml).toContain('Dự báo dòng tiền');
    expect(reportsHtml).toContain('Thuế GTGT đủ ĐK khấu trừ (TT80)');

    const vendorPortalHtml = renderToStaticMarkup(
      <VendorPortalPage session={vendorSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(vendorPortalHtml).toContain('Tổng quan Đối tác');

    const submitHtml = renderToStaticMarkup(
      <VendorQuickSubmitPage session={vendorSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(submitHtml).toContain('Nộp nhanh &amp; Kiểm tra trước NĐ123');

    const stmtHtml = renderToStaticMarkup(
      <VendorStatementsPage session={vendorSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(stmtHtml).toContain('Đối soát công nợ &amp; Lịch sử hóa đơn');

    const inboxHtml = renderToStaticMarkup(
      <NotificationsInboxPage session={vendorSession} onNavigate={vi.fn()} onNotice={vi.fn()} />,
    );
    expect(inboxHtml).toContain('Hộp thư thông báo');

    const guideHtml = renderToStaticMarkup(
      <GuidePage session={adminSession} onNavigate={vi.fn()} />,
    );
    expect(guideHtml).toContain('Hướng dẫn &amp; Chuẩn NĐ123');
    expect(guideHtml).toContain('5 luật bảo vệ Fraud Shield');

    setLocale('en');
    const enOverviewHtml = renderToStaticMarkup(
      <TooltipProvider>
        <OverviewPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );
    expect(enOverviewHtml).toContain('Payables &amp; Verification Overview');
    expect(enOverviewHtml).toContain('Disbursement Progress &amp; Incoming Invoices');
    expect(enOverviewHtml).toContain('Payables by Vendor');
  });

  it('renders FileDropzone and Decree 123 formatted XML InvoiceDocumentViewer', () => {
    const dropzoneHtml = renderToStaticMarkup(
      <FileDropzone onFileSelect={vi.fn()} title="Kéo thả hóa đơn vào đây" />,
    );
    expect(dropzoneHtml).toContain('Kéo thả hóa đơn vào đây');
    expect(dropzoneHtml).toContain('role="button"');

    const xmlViewerHtml = renderToStaticMarkup(
      <InvoiceDocumentViewer
        expenseId="exp-1"
        vendorName="Công ty TNHH Thiết Bị Văn Phòng Minh An"
        organizationName="Verune Corp"
        invoice={{
          id: 'inv-1',
          organizationId: adminSession.organizationId,
          expenseId: 'exp-1',
          version: 1,
          isActive: true,
          filename: 'HD-001.xml',
          mimeType: 'application/xml',
          byteSize: 2048,
          sha256: 'a'.repeat(64),
          storageKey: 'org/exp-1/HD-001.xml',
          storageBackend: 'local',
          extractedFields: {
            invoiceNumber: '00001234',
            invoiceSeries: '1C26TMA',
            issueDate: '2026-12-20',
            sellerTaxCode: '0312456782',
            buyerTaxCode: '0101245486',
            subtotalVnd: 10000000,
            vatAmountVnd: 1000000,
            totalVnd: 11000000,
          },
          editedFields: {},
          templateCode: '1',
          taxAuthorityCode: 'M1-26-ABCDE-00001234',
          sellerBankAccount: '19036512345678',
          sellerBankName: 'Techcombank',
          hasDigitalSignature: true,
          signatureValid: true,
          signatureDetails: {
            sellerSigned: true,
            cqtSigned: true,
            signatureValid: true,
            subject: 'CN=Minh An Co',
          },
          lineItems: [
            {
              lineNo: 1,
              sku: 'PRN-01',
              description: 'Máy in laser màu',
              unit: 'Cái',
              quantity: 2,
              unitPriceVnd: 5000000,
              vatRate: 10,
              vatAmountVnd: 1000000,
              lineTotalVnd: 10000000,
              confidence: 0.99,
            },
          ],
          fieldConfidences: {},
          overrideHistory: [],
          matchStatus: 'matched',
          mismatchReasons: [],
          fraudFindings: [],
          extractionProvider: 'xml_parser',
          submittedBy: adminSession.subject,
          createdAt: '2026-12-20T09:00:00.000Z',
          updatedAt: '2026-12-20T09:00:00.000Z',
        }}
      />,
    );
    expect(xmlViewerHtml).toContain('data-testid="decree123-xml-viewer"');
    expect(xmlViewerHtml).toContain('HÓA ĐƠN GIÁ TRỊ GIA TĂNG (NĐ123)');
    expect(xmlViewerHtml).toContain('Máy in laser màu');
    expect(xmlViewerHtml).toContain('0312456782');
    expect(xmlViewerHtml).toContain('Chữ ký số hợp lệ');
    expect(xmlViewerHtml).toContain('M1-26-ABCDE-000012');

    // Verify EN domain labels dictionary for Fraud Shield, mismatch reasons, and job statuses
    expect(getFraudCodeLabel('MST_WATCHLIST_HIT', 'en')).toBe('Tax ID Watchlist Hit');
    expect(getExtractionJobStatusLabel('completed', 'en')).toBe('Completed');
    expect(
      getMismatchReasonMessage(
        { code: 'TOTAL_MISMATCH', field: 'totalVnd', deltaVnd: 500000, messageVi: 'Lệch tổng tiền' },
        'en',
      ),
    ).toContain('+500,000 VND');
  });
});
