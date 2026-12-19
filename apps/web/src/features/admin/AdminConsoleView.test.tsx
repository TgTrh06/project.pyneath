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
  it('renders Checker console tabs including Audit Trail SHA-256 and Pipeline Metrics', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Bảng Kiểm duyệt &amp; Quản trị (Checker)');
    expect(html).toContain('data-testid="admin-tab-checker"');
    expect(html).toContain('data-testid="admin-tab-master"');
    expect(html).toContain('data-testid="admin-tab-users"');
    expect(html).toContain('data-testid="admin-tab-audit"');
    expect(html).toContain('data-testid="admin-tab-metrics"');
    expect(html).toContain('aria-label="Làm mới hàng đợi kiểm duyệt"');
  });
});
