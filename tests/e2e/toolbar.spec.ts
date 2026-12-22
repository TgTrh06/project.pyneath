import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sample from './fixtures/workflow.json';

async function setup(page: Page, role = 'admin') {
  const bundles = sample.map(bundle => role === 'vendor' ? {
    ...bundle,
    workGroup: bundle.workGroup === 'completed' ? 'completed' : ['demo-0', 'demo-1'].includes(bundle.id) ? 'needs_action' : 'waiting',
    workReasons: bundle.workGroup === 'completed' ? [] : ['demo-0', 'demo-1'].includes(bundle.id) ? ['reply_required'] : [bundle.status === 'processing' ? 'system_processing' : 'awaiting_response'],
  } : { ...bundle });
  const state = { bundles, calls: [] as string[] };
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    state.calls.push(path);
    return route.fulfill({ json: path.endsWith('/auth/session') ? {
      authenticated: true, csrfToken: 'a'.repeat(64), account: {
        id: '12345678-1234-4234-8234-123456789abc', email: 'anh@example.com',
        fullName: 'Nguyễn Thị Ánh', role, vendorId: role === 'vendor' ? '12345678-1234-4234-8234-123456789abc' : null,
        organizationId: '12345678-1234-4234-8234-123456789abb', organizationName: 'Công ty TNHH An Phú',
      },
    } : path.endsWith('/bundles') ? { bundles: state.bundles } : { preferences: { ocrConfidenceThreshold: 85 } } });
  });
  await page.goto('/#' + (role === 'admin' ? 'admin/approvals' : role === 'vendor' ? 'vendor/bundles' : 'accountant/queue'));
  await expect(page.locator('tbody tr')).toHaveCount(12);
  return state;
}

test('single selection, overlapping reasons, badge search scope and stable KPI totals', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const state = await setup(page);
  const toolbar = page.getByTestId('adaptive-filter-toolbar');
  await toolbar.getByRole('button', { name: 'Cần xử lý 5', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await toolbar.getByRole('button', { name: /Lọc trạng thái/ }).click();
  await page.getByRole('menuitemradio', { name: 'Sai lệch đối chiếu 2', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(toolbar.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(toolbar.getByRole('button', { name: /Sai lệch đối chiếu 2.*Lọc trạng thái/ })).toBeVisible();
  await toolbar.getByRole('textbox').fill('0000128');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(toolbar.getByRole('button', { name: 'Tất cả 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tổng hồ sơ 12', exact: true })).toBeVisible();
  await toolbar.getByRole('textbox').fill('không tìm thấy');
  await expect(toolbar.getByRole('button', { name: 'Tất cả', exact: true })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(0);
  await toolbar.getByRole('textbox').clear();
  await toolbar.getByRole('button', { name: 'Tất cả 12', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(12);
  expect(state.calls.filter(path => /\/bundles\//.test(path))).toHaveLength(0);
});

test('continuous resizing preserves a single row, active label, query and focus', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-desktop', 'Continuous size sweep on Chromium');
  test.setTimeout(60000);
  await setup(page);
  const toolbar = page.getByTestId('adaptive-filter-toolbar');
  await page.setViewportSize({ width: 1440, height: 900 });
  await toolbar.getByRole('button', { name: 'Đã hoàn tất 4', exact: true }).click();
  await toolbar.getByRole('textbox').fill('0');
  for (let width = 1440; width >= 320; width -= 32) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => toolbar.evaluate(element => {
      const root = element.getBoundingClientRect();
      const controls = [...element.querySelectorAll('button,input')].filter(node => node.getBoundingClientRect().width > 0);
      const boxes = controls.map(node => node.getBoundingClientRect());
      return element.scrollWidth <= element.clientWidth + 1 &&
        boxes.every(box => box.left >= root.left - 1 && box.right <= root.right + 1 && box.top >= root.top && box.bottom <= root.bottom + 1) &&
        boxes.every((box, index) => !index || box.left >= boxes[index-1].right - 1);
    })).toBe(true);
    await expect(toolbar.getByRole('textbox')).toHaveValue('0');
    await expect(page.locator('tbody tr')).toHaveCount(4);
    if (width <= 400) {
      await expect(toolbar.locator('[data-work-tab]')).toHaveCount(0);
      await expect(toolbar.getByRole('button', { name: /Đã hoàn tất 4.*Lọc trạng thái/ })).toBeVisible();
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(toolbar.getByRole('button', { name: 'Đã hoàn tất 4', exact: true })).toBeVisible();
  await toolbar.getByRole('button', { name: 'Đã hoàn tất 4', exact: true }).focus();
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(toolbar.getByRole('button', { name: /Lọc trạng thái/ })).toBeFocused();
  await toolbar.getByRole('button', { name: /Lọc trạng thái/ }).press('Enter');
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitemradio', { name: 'Đã từ chối', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toolbar.getByRole('button', { name: /Lọc trạng thái/ })).toBeFocused();
});

test('badge digit growth and delayed data do not misstate counts or overflow', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 768, height: 900 });
  const state = await setup(page);
  const toolbar = page.getByTestId('adaptive-filter-toolbar');
  for (const amount of [9, 10, 99, 100, 1000]) {
    state.bundles = Array.from({ length: amount }, (_, i) => ({ ...sample[0], id: 'large-' + i }));
    await page.reload();
    await expect(page.locator('tbody tr')).toHaveCount(amount);
    await expect(toolbar.getByRole('button', { name: new RegExp('Tất cả ' + amount) }).first()).toBeVisible();
    await expect.poll(() => toolbar.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  }
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/reconciliation/bundles', async route => {
    await pending;
    await route.fulfill({ json: { bundles: [] } });
  });
  await page.reload();
  await expect(toolbar.locator('[aria-label="Đang tải"]:visible').first()).toBeVisible();
  await expect(toolbar.getByRole('button').filter({ hasText: '0' })).toHaveCount(0);
  release();
  await expect(toolbar.locator('[aria-label="Đang tải"]')).toHaveCount(0);
  await expect(page.locator('tbody tr')).toHaveCount(0);
});

for (const role of ['admin', 'accountant', 'vendor']) {
  test(role + ' toolbar responds to sidebar and provides accessible overflow', async ({ page }, info) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await setup(page, role);
    const toolbar = page.getByTestId('adaptive-filter-toolbar');
    await expect(toolbar.locator('[data-work-tab]')).toHaveCount(4);
    await page.getByRole('button', { name: 'Thu gọn thanh điều hướng' }).click();
    await expect(toolbar.locator('[data-work-tab]')).toHaveCount(4);
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(toolbar.locator('[data-work-tab]')).toHaveCount(0);
    await toolbar.getByRole('button', { name: /Lọc trạng thái/ }).click();
    if (role === 'vendor') {
      await expect(page.getByRole('menu')).not.toContainText('Xác minh');
      await page.getByRole('menuitemradio', { name: 'Cần phản hồi 2', exact: true }).click();
      await expect(page.locator('tbody tr')).toHaveCount(2);
    }
    if (info.project.name === 'chromium-desktop') {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        expect(result.violations.map(item => [item.id, item.nodes.map(node => [node.target, node.html, node.failureSummary])])).toEqual([]);
      }
    }
  });
}
