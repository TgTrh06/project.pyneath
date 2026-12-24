import { expect, test, type Page } from '@playwright/test';

const adminAccount = {
  id: '12345678-1234-4234-8234-123456789abc',
  email: 'admin@verune.vn',
  fullName: 'Quản trị viên doanh nghiệp',
  role: 'admin',
  organizationId: '12345678-1234-4234-8234-123456789abb',
  organizationName: 'Công ty Cổ phần Verune Việt Nam',
  vendorId: null,
};

async function mockAuthenticatedPortal(page: Page, role: 'admin' | 'accountant' | 'vendor' = 'admin') {
  const account = {
    ...adminAccount,
    role,
    vendorId: role === 'vendor' ? '22345678-1234-4234-8234-123456789abc' : null,
  };
  await page.route('**/api/v1/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/auth/session') || pathname.endsWith('/auth/login')) {
      return route.fulfill({ json: { authenticated: true, account, csrfToken: 'a'.repeat(64) } });
    }
    if (pathname.endsWith('/expenses/dashboard')) {
      return route.fulfill({
        json: {
          totalExpenses: 3,
          pendingReview: 1,
          approvedCount: 1,
          matchedRatePct: 66.7,
          fraudAlertCount: 1,
          totalExpectedVnd: 51_700_000,
          statusCounts: { assigned: 1, mismatch: 1, approved: 1 },
          activityDays: [{ date: '2026-12-24', count: 2 }],
          actionableExpenses: [],
        },
      });
    }
    if (pathname.endsWith('/expenses')) return route.fulfill({ json: { expenses: [] } });
    if (pathname.endsWith('/vendors')) return route.fulfill({ json: { vendors: [] } });
    if (pathname.endsWith('/watchlist')) return route.fulfill({ json: { entries: [] } });
    if (pathname.endsWith('/audit-events')) return route.fulfill({ json: { events: [] } });
    if (pathname.endsWith('/admin/users')) return route.fulfill({ json: { users: [] } });
    if (pathname.endsWith('/organization')) {
      return route.fulfill({
        json: {
          organization: {
            id: account.organizationId,
            name: account.organizationName,
            taxCode: '0109998888',
            status: 'active',
            createdAt: '2026-12-19T00:00:00Z',
          },
        },
      });
    }
    if (pathname.endsWith('/notifications')) {
      return route.fulfill({ json: { notifications: [], unreadCount: 0 } });
    }
    if (pathname.endsWith('/me/preferences')) {
      return route.fulfill({
        json: {
          preferences: { theme: 'light', palette: 'pine', ocrConfidenceThreshold: 85, locale: 'vi' },
          reviewPolicy: { ocrRequiredThreshold: 85 },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
}

test('admin navigates across Mainline shell routes (overview, expenses, vendors, audit, users, settings)', async ({ page }) => {
  await mockAuthenticatedPortal(page, 'admin');
  await page.goto('/#overview');
  await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' })).toBeVisible();
  await expect(page.getByTestId('overview-kpi-strip')).toBeVisible();

  await page.goto('/#expenses');
  await expect(page.getByRole('heading', { level: 1, name: 'Chi phí & Hóa đơn' })).toBeVisible();

  await page.goto('/#vendors');
  await expect(page.getByRole('heading', { level: 1, name: 'Nhà cung cấp & Watchlist MST' })).toBeVisible();

  await page.goto('/#audit');
  await expect(page.getByRole('heading', { level: 1, name: 'Sổ nhật ký kiểm toán SHA-256' })).toBeVisible();

  await page.goto('/#users');
  await expect(page.getByRole('heading', { level: 1, name: 'Thành viên & Phân quyền' })).toBeVisible();

  await page.goto('/#settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Cài đặt' })).toBeVisible();
});

test('vendor is restricted to #expenses and #settings and redirected from admin routes', async ({ page }) => {
  await mockAuthenticatedPortal(page, 'vendor');
  await page.goto('/#users');
  await expect(page).toHaveURL('/#expenses');
  await expect(page.getByRole('heading', { level: 1, name: 'Hóa đơn của nhà cung cấp' })).toBeVisible();
});
