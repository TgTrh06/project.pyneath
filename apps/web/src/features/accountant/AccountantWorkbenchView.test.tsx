import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { AccountantWorkbenchView } from './AccountantWorkbenchView';

const accountantSession: AuthSession = {
  subject: '12345678-1234-1234-1234-123456789abc',
  email: 'maker@pyneath.vn',
  fullName: 'Trần Kế Toán',
  role: 'accountant',
  organizationId: '22345678-1234-1234-1234-123456789abc',
  organizationName: 'Công ty Pyneath',
  vendorId: null,
};

describe('AccountantWorkbenchView', () => {
  it('renders Maker queue page with KPI cards, create CTA, org badge, and refresh button', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AccountantWorkbenchView session={accountantSession} section="queue" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Hàng đợi đối chiếu (Maker)');
    expect(html).toContain('data-testid="accountant-go-upload-btn"');
    expect(html).toContain('Công ty Pyneath');
    expect(html).toContain('aria-label="Làm mới hàng đợi hồ sơ"');
  });

  it('renders internal upload page on upload section', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AccountantWorkbenchView session={accountantSession} section="upload" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tạo giao dịch mới');
    expect(html).toContain('data-testid="internal-upload-files"');
    expect(html).toContain('Thiết lập thủ công');
    expect(html).not.toContain('data-testid="internal-upload-submit"');
  });
});
