import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const account = {
  id: '12345678-1234-4234-8234-123456789abc', email: 'anh@example.com',
  fullName: 'Nguyễn Thị Ánh', vendorId: null,
  organizationId: '12345678-1234-4234-8234-123456789abb', organizationName: 'Công ty TNHH An Phú',
};
const detail = {
  id: 'demo-123', bundleCode: 'HS-1028', version: 2, status: 'proposed_approval', riskLevel: 'low',
  vendorName: 'Minh Phát', fieldCorrectionRate: 0, ocrEditedFieldsCount: 0, ocrTotalFieldsCount: 0,
  purchaseOrderId: 'po-123', grnId: 'grn-123', purchaseOrder: { id: 'po-123' }, grn: { id: 'grn-123' },
  documents: [{ docType: 'invoice_xml', extractionStatus: 'extracted', boundingBoxes: [], filename: 'invoice.xml', id: 'doc-123', storageBackend: 'local', sha256: 'a'.repeat(64), mimeType: 'application/xml', xmlParsedFields: null, ocrPayload: null, editedFields: null }], clarifications: [], lineItems: [],
  matchResult: { overallStatus: 'matched', threeWaySummary: { withinTolerance: true, invoiceTotalVnd: 125000000 }, discrepancies: [], fraudFindings: [], semanticMatches: [] }, proposedBy: account.id, proposedAt: '2026-12-18T02:00:00Z',
  submittedBy: account.id, updatedAt: '2026-12-18T02:00:00Z', invoiceNumber: '0000128',
};

async function mockPortal(page: Page, role = 'admin', authenticated = true) {
  const state = {
    account: { ...account, role, vendorId: role === 'vendor' ? account.id : null },
    authenticated, expire: false, bundle: { ...detail }, requests: [] as string[],
  };
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    state.requests.push(path);
    const send = (json: object) => route.fulfill({ json });
    if (path.endsWith('/auth/logout')) {
      state.authenticated = false;
      return send({});
    }
    if (path.endsWith('/auth/login')) state.authenticated = true;
    if (path.includes('/auth/')) return send(state.authenticated
      ? { authenticated: true, account: state.account, csrfToken: 'a'.repeat(64) }
      : { authenticated: false, account: null, csrfToken: 'b'.repeat(64) });
    if (path.endsWith('/metrics')) return send({});
    if (path.endsWith('/upload-drafts')) return send({drafts:[]});
    if (path.endsWith('/bundles/demo-123/decision')) return send({ bundle: { ...state.bundle, status: 'approved', decidedBy: state.account.id } });
    if (path.endsWith('/bundles/demo-123')) {
      if (state.expire) {
        state.expire = state.authenticated = false;
        return route.fulfill({ status: 401, json: { code: 'UNAUTHENTICATED' } });
      }
      return send({ bundle: state.bundle });
    }
    if (path.endsWith('/bundles')) return send({ bundles: [state.bundle] });
    if (path.endsWith('/me/preferences')) return send({ preferences: { ocrConfidenceThreshold: 85 } });
    if (path.endsWith('/users')) return send({ users: [] });
    if (path.endsWith('/notifications')) return send({ notifications: [], unreadCount: 0 });
    if (path.endsWith('/features')) return send({ mode: 'full', flags: { fraudShield: true, auditHashChain: true, threeWayAdvanced: true, demoShowcase: true } });
    if (path.endsWith('/expenses/vendors')) return send({ vendors: [] });
    if (path.endsWith('/expenses')) return send({ expenses: [] });
    return send({});
  });
  return state;
}

async function login(page: Page) {
  await page.locator('input[name=email]').fill(account.email);
  await page.locator('input[name=password]').fill('Example-Pass-099');
  await page.getByTestId('auth-submit-btn').click();
}

for (const [role, hash] of [['vendor', 'vendor/expenses'], ['accountant', 'expenses'], ['admin', 'expenses']]) {
  test(role + ' enters its own workspace after login', async ({ page }) => {
    await mockPortal(page, role, false);
    await page.goto('/#login');
    await login(page);
    await expect(page).toHaveURL('/#' + hash);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
}

test('preserves deep links and confirms self approval with valid evidence', async ({ page }) => {
  const state = await mockPortal(page, 'admin', false);
  await page.goto('/#admin/users');
  await expect(page.getByTestId('auth-submit-btn')).toBeVisible();
  expect(state.requests.some(path => path.endsWith('/users'))).toBe(false);
  await login(page);
  await expect(page).toHaveURL('/#admin/users');
  await expect(page.getByTestId('nav-tab-admin-users')).toHaveAttribute('aria-current', 'page');
  state.expire = true;
  await page.goto('/#admin/bundles/demo-123');
  await login(page);
  await expect(page).toHaveURL('/#admin/bundles/demo-123');
  await expect(page.locator('header')).toContainText('HS-1028 · v2');

  await expect(page.getByTestId('checker-approve-btn')).toBeEnabled();
  await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
  await expect(page.getByTestId('checker-reject-btn')).toBeEnabled();
  await page.getByTestId('admin-inspector-tab-decision').click();
  await expect(page.locator('main')).toContainText('Thời điểm trình');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  state.bundle.proposedBy = 'another-account';
  await page.reload();
  await expect(page.getByTestId('checker-approve-btn')).toBeEnabled();
  await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
});

test('self approval requires confirmation and records a completed decision', async ({ page }) => {
  const state = await mockPortal(page);
  await page.goto('/#admin/bundles/demo-123');
  await page.getByTestId('checker-approve-btn').click();
  await expect(page.getByRole('dialog')).toContainText('Tự phê duyệt');
  expect(state.requests.some(path => path.endsWith('/decision'))).toBe(false);
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click();
  expect(state.requests.some(path => path.endsWith('/decision'))).toBe(false);
  await page.getByTestId('checker-approve-btn').click();
  await page.getByTestId('confirm-decision-btn').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('checker-approve-btn')).toBeDisabled();
  expect(state.requests.some(path => path.endsWith('/decision'))).toBe(true);
});

test('remembers workspace through settings and a new login on the same browser', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockPortal(page);
  await page.goto('/#admin/approvals');
  await expect(page.getByTestId('workspace-approval')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/#settings');
  await expect(page.getByTestId('workspace-approval')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('user-menu-trigger').click();
  await page.getByTestId('logout-btn').click();
  await expect(page).toHaveURL('/#home');
  await page.goto('/#login');
  await login(page);
  await expect(page).toHaveURL('/#admin/approvals');
});

test('a new account after expiry cannot inherit the previous detail', async ({ page }) => {
  const state = await mockPortal(page);
  await page.goto('/#admin');
  await expect(page.getByTestId('admin-bundle-demo-123')).toBeVisible();
  state.expire = true;
  await page.getByTestId('admin-bundle-demo-123').click();
  await expect(page.getByTestId('auth-submit-btn')).toBeVisible();
  state.account.id = '12345678-1234-4234-8234-123456789aac';
  state.requests.length = 0;
  await login(page);
  await expect(page).toHaveURL('/#expenses');
  expect(state.requests.some(path => path.endsWith('/bundles/demo-123'))).toBe(false);
  await page.getByTestId('user-menu-trigger').click();
  await page.getByTestId('logout-btn').click();
  await expect(page).toHaveURL('/#home');
});

test('denied links do not fetch a protected page', async ({ page }) => {
  const state = await mockPortal(page, 'vendor');
  await page.goto('/#admin/users');
  await expect(page).toHaveURL('/#vendor/expenses');
  expect(state.requests.some(path => path.endsWith('/users'))).toBe(false);
  await expect(page.getByTestId('workspace-management')).toHaveCount(0);
});

test('admin retains accountant links, opens shared settings and returns home from profile', async ({ page }) => {
  await mockPortal(page);
  await page.goto('/#accountant/queue');
  await expect(page.getByTestId('queue-bundle-demo-123')).toBeVisible();
  await page.getByTestId('user-menu-trigger').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cài đặt cá nhân' }).click();
  await expect(page).toHaveURL('/#settings');
  await page.getByTestId('user-menu-trigger').click();
  await page.getByRole('link', { name: 'Trang chủ Verune' }).click();
  await expect(page).toHaveURL('/#home');
});

test('desktop sidebar restores list preference, switches workspace, isolates organization', async ({ page }) => {
  test.skip(test.info().project.name.startsWith('mobile'), 'Desktop sizing and keyboard navigation');
  await page.setViewportSize({ width: 1366, height: 768 });
  const state = await mockPortal(page);
  const sidebar = page.getByTestId('portal-sidebar');
  await page.goto('/#admin');
  await expect(sidebar).toHaveCSS('width', '240px');
  await page.getByTestId('admin-bundle-demo-123').click();
  await expect(sidebar).toHaveCSS('width', '64px');
  await page.getByRole('button', { name: 'Mở rộng thanh điều hướng' }).press('Enter');
  await expect(sidebar).toHaveCSS('width', '240px');
  await page.goBack();
  await expect(page.getByTestId('admin-bundle-demo-123')).toBeVisible();
  await page.goForward();
  await expect(sidebar).toHaveCSS('width', '64px');
  await page.getByRole('button', { name: 'Quay lại Hồ sơ giao dịch' }).click();
  await expect(sidebar).toHaveCSS('width', '240px');
  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng' }).click();
  await page.reload();
  await expect(sidebar).toHaveCSS('width', '64px');
  await page.goto('/#admin/demo-123');
  await expect(page.locator('header')).toContainText('HS-1028');
  await page.getByRole('button', { name: 'Chuyển không gian làm việc' }).click();
  await page.getByTestId('workspace-management').click();
  await expect(page).toHaveURL('/#admin/metrics');
  await page.getByTestId('nav-tab-admin-users').click();
  await expect(page).toHaveURL('/#admin/users');
  await expect(page.getByTestId('user-menu-trigger')).toContainText(account.fullName);
  state.account.organizationId = '12345678-1234-4234-8234-123456789aba';
  await page.reload();
  await expect(sidebar).toHaveCSS('width', '240px');
  await page.getByTestId('workspace-approval').click();
  await expect(page).toHaveURL('/#admin/approvals');
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(sidebar).toHaveCSS('width', '64px');
});

test('drawer returns focus and vendor shortcuts stay usable at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockPortal(page, 'vendor');
  await page.goto('/#vendor');
  const button = page.getByRole('button', { name: 'Mở menu điều hướng' });
  await button.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await button.click();
  await page.getByRole('dialog').getByTestId('nav-tab-vendor-bundles').click();
  await expect(page.locator('main')).toBeFocused();
  const shortcuts = page.getByRole('navigation', { name: 'Tác vụ nhà cung cấp' });
  await expect(shortcuts.getByRole('button')).toHaveCount(5);
  await shortcuts.getByText('Nộp tệp').click();
  await expect(page).toHaveURL('/#vendor/upload');
  await shortcuts.getByText('Hồ sơ').click();
  await expect(page).toHaveURL('/#vendor/bundles');
  await button.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('portal-sidebar')).toBeVisible();
});

for (const role of ['vendor', 'admin']) {
  test(role + ' entry fits and passes automated accessibility checks', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium-desktop', 'Fixed viewport checks');
    test.setTimeout(60000);
    await mockPortal(page, role);
    await page.goto('/#' + role);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
        const clipped = await page.locator('body, table, td, tbody tr').evaluateAll(nodes =>
          nodes.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.outerHTML.slice(0, 90)));
        expect.soft(clipped).toEqual([]);
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        expect.soft(violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]), width + colorScheme).toEqual([]);
      }
    }
  });
}
