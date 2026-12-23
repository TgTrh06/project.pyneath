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
  it('renders unified approvals queue by default with create CTA and refresh button', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="approvals" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Hồ sơ giao dịch');
    expect(html).toContain('data-testid="admin-go-upload-btn"');
    expect(html).toContain('aria-label="Làm mới hàng đợi kiểm duyệt"');
  });

  it('renders internal upload page on upload section', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="upload" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tạo giao dịch mới');
    expect(html).toContain('data-testid="internal-upload-files"');
    expect(html).toContain('Thiết lập thủ công');
    expect(html).not.toContain('data-testid="internal-upload-submit"');
  });

  it('renders audit trail page with SHA-256 chain verify control', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="audit" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Nhật ký kiểm toán');
    expect(html).toContain('data-testid="verify-chain-btn"');
  });

  it('renders pipeline metrics page', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AdminConsoleView session={adminSession} section="metrics" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tổng quan vận hành');
  });
});
