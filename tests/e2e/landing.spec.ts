import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const anonymousSession = {
  authenticated: false,
  account: null,
  csrfToken: 'a'.repeat(64),
};

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/auth/session', route => route.fulfill({ json: anonymousSession }));
  await page.addInitScript(() => {
    localStorage.setItem('pyneath:landing-scene', JSON.stringify({ light: true, motion: false, time: 'day', weather: 'clear' }));
  });
});

test('landing supports its primary keyboard and responsive journey', async ({ page }, testInfo) => {
  await page.goto('/#home');
  await expect(page).toHaveTitle('Pyneath — Trợ lý sắp xếp lịch & giữ nhịp tập trung cá nhân');
  await expect(page.locator('#landing-main')).not.toContainText(/RAG|DAG|CP-SAT|OR-Tools|Empirical Bayes|Neuro-Symbolic|Multi-Agent|Telemetry|Plan Diff/i);
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1, name: /Lịch ngày linh hoạt/ })).toBeVisible();

  const skipLink = page.getByRole('link', { name: 'Đến nội dung chính' });
  if (testInfo.project.name === 'chromium-desktop') {
    await page.keyboard.press('Tab');
  } else {
    // WebKit and Firefox automation inherit platform link-tab preferences.
    // Focus directly, then keep the activation assertion keyboard-driven.
    await skipLink.focus();
  }
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#landing-main')).toBeFocused();

  const trailChoices = page.getByRole('group', { name: 'Chọn tình huống minh họa' });
  const secondChoice = trailChoices.getByRole('button', { name: /Phát sinh việc gấp 30 phút/ });
  await secondChoice.click();
  await expect(secondChoice).toHaveAttribute('aria-pressed', 'true');

  const applyButton = page.getByRole('button', { name: 'Thử áp dụng' });
  const undoButton = page.getByRole('button', { name: 'Hoàn tác' });
  await expect(undoButton).toBeDisabled();
  await applyButton.click();
  await expect(page.getByRole('heading', { level: 2, name: /Đã chèn việc gấp vào 15:45/ })).toBeVisible();
  await expect(undoButton).toBeEnabled();
  await undoButton.click();
  await expect(page.getByRole('button', { name: 'Thử áp dụng' })).toBeEnabled();

  await expect(page.locator('header').getByRole('link', { name: 'Đăng nhập' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Bắt đầu ngay' }).first()).toHaveAttribute('href', '#register');

  if (testInfo.project.name === 'chromium-desktop') {
    const barBox = await page.locator('header > div').boundingBox();
    const logoBox = await page.locator('header a[href="#home"]').boundingBox();
    const navBox = await page.locator('header nav[aria-label="Trang giới thiệu"]').boundingBox();
    expect(barBox).not.toBeNull();
    expect(logoBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(logoBox!.x - barBox!.x).toBeLessThanOrEqual(24);
    expect(Math.abs(navBox!.x + navBox!.width / 2 - (barBox!.x + barBox!.width / 2))).toBeLessThanOrEqual(2);
  }

  const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);

  await page.locator('#landing-main').getByRole('link', { name: 'Bắt đầu ngay' }).first().click();
  const accountTabs = page.getByRole('navigation', { name: 'Chế độ tài khoản' });
  await expect(accountTabs).toBeVisible();
  await expect(accountTabs.getByRole('link', { name: 'Tạo tài khoản' })).toHaveAttribute('aria-current', 'page');
  await accountTabs.getByRole('link', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập vào Pyneath' })).toBeVisible();
});

test('mobile menu closes with Escape and restores focus', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('mobile-'), 'Mobile navigation only');
  await page.goto('/#home');
  const menu = page.getByRole('button', { name: 'Mở menu' });
  await menu.click();
  await expect(page.getByRole('dialog', { name: 'Menu Pyneath' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Menu Pyneath' })).toBeHidden();
  await expect(menu).toBeFocused();
});

test('landing has no automated WCAG A or AA violations', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'One deterministic axe pass; browser journeys run separately');
  await page.goto('/#home');
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.lp-world')
    .analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);

  // Verify Dark mode + alternate palette contrast independently (UI/UX Pro Max Light/Dark parity)
  await page.getByRole('button', { name: /Giao diện và bảng màu/ }).first().click();
  await page.getByRole('button', { name: 'Tối', exact: true }).click();
  await page.getByRole('button', { name: /Nordic Slate/ }).click();
  await page.keyboard.press('Escape');
  const darkResult = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(darkResult.violations, JSON.stringify(darkResult.violations, null, 2)).toEqual([]);
});
