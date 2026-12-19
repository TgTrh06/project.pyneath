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
  it('renders Maker Workbench header, queue filter, and Vietnamese UI labels', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AccountantWorkbenchView session={accountantSession} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Bàn đối chiếu Kế toán (Maker)');
    expect(html).toContain('Hàng đợi hồ sơ');
    expect(html).toContain('Công ty Pyneath');
    expect(html).toContain('aria-label="Làm mới hàng đợi hồ sơ"');
  });
});
