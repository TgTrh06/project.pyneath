import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../shared/auth/auth';
import { setLocale } from '../shared/i18n';
import { UserMenuPopover } from './UserMenuPopover';

const adminSession: AuthSession = {
  subject: '12345678-1234-4234-8234-123456789abc',
  email: 'admin.6695cc@demo.verune.vn',
  fullName: 'Quản trị viên doanh nghiệp',
  role: 'admin',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Demo Corp #6695CC',
  vendorId: null,
};

describe('UserMenuPopover', () => {
  afterEach(() => {
    setLocale('vi');
  });

  it('renders trigger cleanly for long Vietnamese admin display names', () => {
    const html = renderToStaticMarkup(
      <UserMenuPopover session={adminSession} onNavigate={vi.fn()} onLogout={vi.fn()} />,
    );
    expect(html).toContain('data-testid="user-menu-trigger"');
    expect(html).toContain('Quản trị viên doanh nghiệp');
    expect(html).toContain('max-w-[216px]');
  });
});
