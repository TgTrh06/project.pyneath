import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const anonymousSession = {
  authenticated: false,
  account: null,
  csrfToken: 'a'.repeat(64),
};

const VIEWPORTS = [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'laptop-1280', width: 1280, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
] as const;

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const dims = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(
    dims.scrollWidth,
    `Horizontal overflow on ${contextLabel}: scrollWidth=${dims.scrollWidth}, clientWidth=${dims.clientWidth}`,
  ).toBeLessThanOrEqual(dims.clientWidth);
}

async function runAxeWcagAA(page: Page, routeLabel: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations,
    `WCAG AA violations on ${routeLabel}: ${JSON.stringify(result.violations, null, 2)}`,
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/auth/session', route => route.fulfill({ json: anonymousSession }));
});

test('landing verifies VIN-02 metadata, demo CTAs, SocraticPreview 3 scenarios, skip-link, and auth navigation with zero errors', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto('/#home');
  await expect(page).toHaveTitle('VIN-02: Pyneath Socratic Studio');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1, name: /Gợi mở từng bước/ })).toBeVisible();

  // Two one-click demo buttons in Hero
  await expect(page.getByTestId('hero-demo-student')).toBeVisible();
  await expect(page.getByTestId('hero-demo-instructor')).toBeVisible();

  // Keyboard skip-link must run BEFORE clicking in-page preview tabs
  const skipLink = page.getByRole('link', { name: 'Đến nội dung chính' });
  if (testInfo.project.name === 'chromium-desktop') {
    await page.keyboard.press('Tab');
  } else {
    await skipLink.focus();
  }
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#landing-main')).toBeFocused();

  // Interactive SocraticPreview across all 3 scenarios
  const preview = page.getByTestId('socratic-preview');
  await expect(preview).toBeVisible();

  // Scenario 1: Misconception + KaTeX
  await expect(preview).toContainText('EEDI-01 · L2 Strategic');
  await expect(preview).toContainText('Phát hiện EEDI-01');
  await expect(preview.locator('.katex').first()).toBeVisible();

  // Scenario 2: BKT Update
  await preview.getByRole('tab', { name: 'Cập nhật BKT' }).click();
  await expect(preview).toContainText('BKT · ZPD Ready');
  await expect(preview).toContainText('Corbett-Anderson BKT');
  await expect(preview.locator('.katex').first()).toBeVisible();

  // Scenario 3: Guardrail Block
  await preview.getByRole('tab', { name: 'Chặn Guardrail' }).click();
  await expect(preview).toContainText('0% Leak · Firewall');
  await expect(preview).toContainText('blocked_injection');
  await expect(preview.locator('.marten-mascot--guardrail')).toBeVisible();

  await assertNoHorizontalOverflow(page, '#home');

  // Navigation to Auth (#login -> #register -> #guest)
  await page.getByRole('link', { name: /Đăng nhập \/ Tạo tài khoản/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Pyneath Studio' })).toBeVisible();
  await expect(page.getByTestId('demo-student-btn')).toBeVisible();
  await expect(page.getByTestId('demo-instructor-btn')).toBeVisible();

  const accountTabs = page.getByRole('navigation', { name: 'Chế độ tài khoản' });
  await expect(accountTabs).toBeVisible();

  await accountTabs.getByRole('link', { name: 'Tạo tài khoản' }).click();
  await expect(accountTabs.getByRole('link', { name: 'Tạo tài khoản' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Tạo tài khoản Pyneath' })).toBeVisible();

  await accountTabs.getByRole('button', { name: 'Học nhanh' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Học nhanh không cần mật khẩu' })).toBeVisible();
  await expect(page.getByTestId('guest-play-btn')).toBeVisible();

  await page.goto('/#guest');
  await expect(page.getByRole('heading', { level: 1, name: 'Học nhanh không cần mật khẩu' })).toBeVisible();
  await expect(page.getByTestId('guest-name-input')).toBeVisible();

  await page.goto('/#register');
  await expect(page.getByRole('heading', { level: 1, name: 'Tạo tài khoản Pyneath' })).toBeVisible();

  await page.goto('/#login');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Pyneath Studio' })).toBeVisible();

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
});

test('landing and auth routes (#home, #login, #register) have zero overflow and zero Axe WCAG AA violations across 1440x900, 1280x800, 390x844', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Deterministic axe accessibility pass across viewports');

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));

  const routes = [
    { hash: '/#home', readySelector: 'h1#lp-title' },
    { hash: '/#login', readySelector: 'h1:has-text("Đăng nhập Pyneath Studio")' },
    { hash: '/#register', readySelector: 'h1:has-text("Tạo tài khoản Pyneath")' },
  ] as const;

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const route of routes) {
      await page.goto(route.hash);
      await expect(page.locator(route.readySelector)).toBeVisible();
      await assertNoHorizontalOverflow(page, `${route.hash} @ ${vp.name}`);
      await runAxeWcagAA(page, `${route.hash} @ ${vp.name}`);
    }
  }

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
});
