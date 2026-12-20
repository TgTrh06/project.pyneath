import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { AdminConsoleView } from './AdminConsoleView';

const adminSession: AuthSession = {
  subject: '12345678-1234-1234-1234-123456789abc',
  email: 'admin@pyneath.vn',
  fullName: 'Nguyễn Quản Trị',
  role: 'admin',
  organizationId: '22345678-1234-1234-1234-123456789abc',
  organizationName: 'Công ty Pyneath',
  vendorId: null,
};

describe('AdminConsoleView', () => {
  it('renders approvals queue by default with refresh button', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="approvals" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Hàng đợi phê duyệt (Checker)');
    expect(html).toContain('aria-label="Làm mới hàng đợi kiểm duyệt"');
  });

  it('renders audit trail page with SHA-256 chain verify control', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="audit" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Nhật ký Kiểm toán Chuỗi băm SHA-256');
    expect(html).toContain('data-testid="verify-chain-btn"');
  });

  it('renders pipeline metrics page', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="metrics" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tổng quan &amp; Chỉ số Pipeline');
  });
});
