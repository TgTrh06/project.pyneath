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

test('landing supports Werewolf simulator, quick room code, Guest Play auth flow, keyboard navigation & responsive layout', async ({ page }, testInfo) => {
  await page.goto('/#home');
  await expect(page).toHaveTitle('Pyneath — Quản trò Ma Sói AI dưới tán thông (CHAT-39)');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1, name: /Đêm xuống ẩn danh/ })).toBeVisible();

  if (testInfo.project.name === 'chromium-desktop') {
    const viewport = page.viewportSize();
    const forestBox = await page.getByTestId('hero-forest').boundingBox();
    expect(viewport).not.toBeNull();
    expect(forestBox).not.toBeNull();
    expect(forestBox!.height).toBeGreaterThanOrEqual(180);
  }

  // Keyboard skip-link must run BEFORE clicking in-page simulator buttons
  const skipLink = page.getByRole('link', { name: 'Đến nội dung chính' });
  if (testInfo.project.name === 'chromium-desktop') {
    await page.keyboard.press('Tab');
  } else {
    await skipLink.focus();
  }
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#landing-main')).toBeFocused();

  // Test interactive Hero Mini-Match Simulator scenarios (Night -> Day #msg Citation -> Prompt Shield)
  await page.getByTestId('hero-sim-day_citations').click();
  await expect(page.locator('[data-sim-mode="day"]')).toBeVisible();
  await page.getByTestId('hero-sim-cite-btn').click();
  await expect(page.locator('[data-highlighted="true"]')).toBeVisible();

  await page.getByTestId('hero-sim-prompt_shield').click();
  await expect(page.locator('[data-sim-mode="night"]')).toContainText('55/55');

  await expect(page.getByTestId('hero-play-cta')).toHaveAttribute('href', '#lobby');
  await expect(page.getByTestId('hero-room-code-input')).toBeVisible();

  const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);

  // Clicking primary Hero CTA while unauthenticated opens AuthView directly in Guest Quick Play mode
  await page.getByTestId('hero-play-cta').click();
  await expect(page.getByTestId('guest-play-btn')).toBeVisible();
  const accountTabs = page.getByRole('navigation', { name: 'Chế độ tài khoản' });
  await expect(accountTabs).toBeVisible();
  await accountTabs.getByRole('link', { name: 'Tạo tài khoản' }).click();
  await expect(accountTabs.getByRole('link', { name: 'Tạo tài khoản' })).toHaveAttribute('aria-current', 'page');
  await accountTabs.getByRole('link', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập vào Pyneath' })).toBeVisible();
});

test('landing and auth routes have zero automated WCAG A or AA violations', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Deterministic axe accessibility pass');
  await page.goto('/#home');
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.lp-world')
    .analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);

  await page.goto('/#login');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập vào Pyneath' })).toBeVisible();
  const loginA11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(loginA11y.violations, JSON.stringify(loginA11y.violations, null, 2)).toEqual([]);

  await page.goto('/#register');
  await expect(page.getByRole('heading', { level: 1, name: 'Tạo tài khoản Pyneath' })).toBeVisible();
  const regA11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(regA11y.violations, JSON.stringify(regA11y.violations, null, 2)).toEqual([]);
});
