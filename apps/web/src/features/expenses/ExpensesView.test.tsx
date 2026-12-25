import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { setLocale } from '../../shared/i18n';
import { ExpensesListPage } from './ExpensesListPage';
import { FraudCenterPage } from './FraudCenterPage';
import { GuidePage } from './GuidePage';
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
    expect(guideHtml).toContain('7 luật bảo vệ Fraud Shield');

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
});
