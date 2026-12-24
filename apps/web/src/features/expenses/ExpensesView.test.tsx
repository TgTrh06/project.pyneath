import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { ExpensesListPage } from './ExpensesListPage';

const adminSession: AuthSession = {
  subject: '12345678-1234-4234-8234-123456789abc',
  email: 'admin@verune.local',
  fullName: 'Quản trị viên',
  role: 'admin',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Corp',
  vendorId: null,
};

const vendorSession: AuthSession = {
  subject: '32345678-1234-4234-8234-123456789abc',
  email: 'vendor@supplier.vn',
  fullName: 'Nhà cung cấp',
  role: 'vendor',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Corp',
  vendorId: '42345678-1234-4234-8234-123456789abc',
};

describe('ExpensesListPage (OJT Core)', () => {
  it('renders expense management header and create button for admin/accountant', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <ExpensesListPage session={adminSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Chi phí Vendor &amp; Hóa đơn OCR');
    expect(html).toContain('data-testid="btn-new-expense"');
  });

  it('hides create button for vendor role', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <ExpensesListPage session={vendorSession} onNavigate={vi.fn()} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Khoản chi phí được giao');
    expect(html).not.toContain('data-testid="btn-new-expense"');
  });
});
