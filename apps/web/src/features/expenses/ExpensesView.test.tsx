import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { ExpensesListPage } from './ExpensesListPage';
import { OverviewPage } from './OverviewPage';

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

  it('renders Mainline overview KPI strip and activity heatmap section', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <OverviewPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tổng quan vận hành');
    expect(html).toContain('data-testid="overview-kpi-strip"');
    expect(html).toContain('Hoạt động đối chiếu 12 tuần gần nhất');
  });
});
