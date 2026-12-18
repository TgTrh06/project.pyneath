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

test('landing verifies Pyneath Chess Socratic #home, 3 moments, 1:1 PixelChessBoard, skip-link, and #login/#register/#guest flows', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto('/#home');
  await expect(page).toHaveTitle('Pyneath — Huấn luyện viên Cờ Vua Chiến thuật');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1, name: /Đọc vị bàn cờ/ })).toBeVisible();

  // Primary CTAs with exact Vietnamese copy and ZERO exposed Demo buttons or algorithm jargon
  const ctaRegister = page.getByTestId('hero-cta-register');
  const ctaLogin = page.getByTestId('hero-cta-login');
  await expect(ctaRegister).toBeVisible();
  await expect(ctaRegister).toContainText('Bắt đầu học miễn phí');
  await expect(ctaLogin).toBeVisible();
  await expect(ctaLogin).toContainText('Đăng nhập');

  await expect(page.getByTestId('demo-student-btn')).toHaveCount(0);
  await expect(page.getByTestId('demo-instructor-btn')).toHaveCount(0);
  await expect(page.getByTestId('quick-demo-details')).toHaveCount(0);

  const bodyText = await page.locator('body').innerText();
  expect(bodyText).not.toMatch(/\b(?:VIN-02|BKT|ZPD|Guardrail|SymPy|Eedi)\b/i);
  expect(bodyText).not.toMatch(/CHESS-/i);
  expect(bodyText).not.toMatch(/Demo\s+(?:Học viên|Huấn luyện viên)/i);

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

  // Interactive ChessHeroPreview across all 3 coaching moments + strict 1:1 board ratio (<= 1.5px)
  const preview = page.getByTestId('chess-hero-preview');
  await expect(preview).toBeVisible();
  const board = preview.getByTestId('pixel-chess-board');
  await expect(board).toBeVisible();
  const boardBox = await board.boundingBox();
  expect(boardBox).not.toBeNull();
  expect(Math.abs((boardBox?.width ?? 0) - (boardBox?.height ?? 0))).toBeLessThanOrEqual(1.5);

  await expect(preview.getByTestId('hero-moment-double_attack')).toHaveAttribute('aria-selected', 'true');
  await expect(preview).toContainText('Chiến thuật · Đòn tấn công đôi');

  await preview.getByTestId('hero-moment-blunder_warning').click();
  await expect(preview.getByTestId('hero-moment-blunder_warning')).toHaveAttribute('aria-selected', 'true');
  await expect(preview).toContainText('Cảnh báo · Treo quân');
  await expect(preview.locator('.marten-mascot--guardrail')).toBeVisible();

  await preview.getByTestId('hero-moment-find_checkmate').click();
  await expect(preview.getByTestId('hero-moment-find_checkmate')).toHaveAttribute('aria-selected', 'true');
  await expect(preview).toContainText('Chiếu hết · Hàng cuối');

  await assertNoHorizontalOverflow(page, '#home');

  // Navigation to Auth (#login -> collapsed quick-demo <details> -> #register -> #guest)
  await ctaLogin.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Pyneath' })).toBeVisible();

  const quickDemo = page.getByTestId('quick-demo-details');
  await expect(quickDemo).toBeVisible();
  await expect(quickDemo).not.toHaveAttribute('open', '');
  await expect(quickDemo).toContainText('Trải nghiệm nhanh không cần tài khoản');

  await quickDemo.locator('summary').click();
  await expect(quickDemo).toHaveAttribute('open', '');
  await expect(page.getByTestId('demo-student-btn')).toBeVisible();
  await expect(page.getByTestId('demo-instructor-btn')).toBeVisible();
  await expect(page.getByTestId('open-guest-mode-btn')).toBeVisible();

  // Switch to Guest via button inside quick-demo-details
  await page.getByTestId('open-guest-mode-btn').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Chơi nhanh không cần mật khẩu' })).toBeVisible();
  await expect(page.getByTestId('guest-name-input')).toBeVisible();
  await expect(page.getByTestId('guest-play-btn')).toBeVisible();

  // Navigate to #register
  const accountTabs = page.getByRole('navigation', { name: 'Chọn hình thức tài khoản' });
  await accountTabs.getByRole('link', { name: 'Tạo tài khoản' }).click();
  await expect(accountTabs.getByRole('link', { name: 'Tạo tài khoản' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Tạo tài khoản học viên' })).toBeVisible();

  // Direct #guest route check
  await page.goto('/#guest');
  await expect(page.getByRole('heading', { level: 1, name: 'Chơi nhanh không cần mật khẩu' })).toBeVisible();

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
    { hash: '/#login', readySelector: 'h1:has-text("Đăng nhập Pyneath")' },
    { hash: '/#register', readySelector: 'h1:has-text("Tạo tài khoản học viên")' },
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
