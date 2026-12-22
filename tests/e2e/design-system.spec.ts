import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const account = {
  id: '12345678-1234-4234-8234-123456789abc', email: 'anh@example.com',
  fullName: 'Nguyễn Thị Ánh', role: 'accountant', vendorId: null,
  organizationId: '12345678-1234-4234-8234-123456789abb', organizationName: 'Công ty TNHH An Phú',
};
const bundles = [
  ['Minh Phát', 'needs_review', 'medium'],
  ['Công ty CP Vận tải Đông Dương', 'discrepancy', 'high'],
  ['An Khang', 'proposed_approval', 'low'],
  ['Thiết bị Đại Việt', 'approved', 'low'],
  ['Công ty TNHH Thương mại và Dịch vụ Kỹ thuật Quốc tế Trường Sơn', 'fraud_flagged', 'critical'],
  ['Vật tư Hoàng Gia', 'needs_review', 'medium'],
  ['Thép Phú An', 'approved', 'low'],
  ['Nội thất Lam Sơn', 'proposed_approval', 'low'],
  ['Công nghệ Bách Việt', 'approved', 'low'],
  ['Gốm Thanh Hà', 'discrepancy', 'medium'],
  ['Văn phòng phẩm Trúc Lâm', 'approved', 'low'],
  ['Bắc Nam Logistics', 'processing', 'low'],
].map(([vendorName, status, riskLevel], i) => ({
  id: 'demo-' + i, proposedBy: status === 'proposed_approval' ? account.id : null, vendorName, status, riskLevel, bundleCode: 'HS-' + (1028 - i),
  invoiceNumber: String(128 - i).padStart(7, '0'), version: i === 1 ? 2 : 1,
  fieldCorrectionRate: [0.025, 0.05, 0, 0][i % 4], updatedAt: new Date(Date.UTC(2026, 11, 18, 3, 42 - i * 18)).toISOString(),
}));

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/session')) return route.fulfill({ json: { authenticated: true, account, csrfToken: 'a'.repeat(64) } });
    if (path.endsWith('/reconciliation/bundles')) return route.fulfill({ json: { bundles } });
    if (path.endsWith('/me/preferences')) return route.fulfill({ json: { preferences: { theme: 'system', ocrConfidenceThreshold: 85, palette: 'pine', locale: 'vi' } } });
    return route.abort();
  });
  await page.goto('/#accountant/queue');
  await expect(page.getByTestId('queue-bundle-demo-0')).toBeVisible();
});

test('system theme follows the OS, explicit preference survives reload, search keeps leading zeros', async ({ page }) => {
  const search = page.getByRole('textbox', { name: 'Tìm kiếm hồ sơ đối chiếu' });
  const toggle = page.getByTestId('theme-toggle-btn');
  const meta = page.locator('meta[name="theme-color"]');
  await search.fill('0000128');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(toggle).toHaveAccessibleName(/Chuyển sang giao diện Sáng/);
  await expect(meta).toHaveAttribute('content', '#121816');
  await toggle.click();
  await expect(search).toHaveValue('0000128');
  await expect(meta).toHaveAttribute('content', '#F8F7F2');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAccessibleName(/Chuyển sang giao diện Tối/);
  await toggle.click();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByTestId('queue-bundle-demo-0')).toBeVisible();
  await expect(toggle).toHaveAccessibleName(/Chuyển sang giao diện Sáng/);
});

test('status filter and keyboard access to queue actions', async ({ page }) => {
  const filter = page.getByRole('button', { name: /Lọc trạng thái hồ sơ/ });
  await filter.press('Enter');
  const approved = page.getByRole('menuitemradio', { name: /Đã phê duyệt/ });
  await approved.focus();
  await approved.press('Enter');
  await expect(page.getByRole('button', { name: /Lọc trạng thái hồ sơ/ })).toBeFocused();
  await expect(page.locator('tbody tr')).toHaveCount(4);
  const open = page.getByRole('button', { name: 'Mở đối chiếu HS-1025' });
  await open.focus();
  await expect(open).toBeFocused();
  await expect(open).toHaveCSS('outline-style', 'solid');
  await open.press('Enter');
  await expect(page).toHaveURL(/#accountant\/bundles\/demo-3$/);
});

test('queue fits the available width and passes automated accessibility checks', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-desktop', 'Run once with fixed viewport sizes');
  test.setTimeout(90000);
  for (const width of [1366, 1024, 390, 1920, 683]) {
    await page.setViewportSize({ width, height: 844 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      await page.evaluate(() => document.fonts.ready);
      const clipped = await page.locator('body, table, td, table > tbody > tr, td > span, dt').evaluateAll(nodes =>
        nodes.filter(el => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0).map(el => el.outerHTML.slice(0, 115)),
      );
      expect(clipped, `${width} ${colorScheme}`).toEqual([]);
      if (width !== 1366 && width !== 390) continue;
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect.soft(violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]), `${width} ${colorScheme}`).toEqual([]);
    }
  }
});
