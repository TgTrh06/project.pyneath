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

  if (testInfo.project.name === 'chromium-desktop') {
    const viewport = page.viewportSize();
    const forestBox = await page.getByTestId('hero-forest').boundingBox();
    expect(viewport).not.toBeNull();
    expect(forestBox).not.toBeNull();
    expect(forestBox!.height).toBeGreaterThanOrEqual(180);
    expect(forestBox!.y).toBeLessThan(viewport!.height);
    expect(forestBox!.y + forestBox!.height).toBeGreaterThanOrEqual(viewport!.height - 16);
    expect(forestBox!.y + forestBox!.height).toBeLessThanOrEqual(viewport!.height + 12);
  }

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

  const trailChoices = page.getByRole('group', { name: 'Chọn câu nói với Marten' });
  const lateChoice = trailChoices.getByRole('button', { name: /Họp trễ 45 phút/ });
  await lateChoice.click();
  await expect(lateChoice).toHaveAttribute('aria-pressed', 'true');

  const applyButton = page.getByRole('button', { name: 'Thử áp dụng' });
  await expect(applyButton).toBeEnabled();
  await expect(page.getByText('14:45', { exact: true })).toBeVisible();

  const urgentChoice = trailChoices.getByRole('button', { name: /Chèn việc gấp 30p/ });
  await urgentChoice.click();
  await expect(urgentChoice).toHaveAttribute('aria-pressed', 'true');
  await expect(applyButton).toBeEnabled();
  await expect(page.getByText('Xử lý yêu cầu gấp (30p)')).toBeVisible();
  await expect(page.getByText('Khóa thói quen', { exact: true })).toBeVisible();

  await applyButton.click();
  await expect(page.getByRole('button', { name: 'Đã áp dụng' })).toBeDisabled();
  await page.getByRole('button', { name: 'Hoàn tác về lịch gốc' }).click();
  await expect(page.getByText('Xử lý yêu cầu gấp (30p)')).toHaveCount(0);

  await expect(page.locator('header').getByRole('link', { name: 'Đăng nhập' })).toHaveCount(0);
  await expect(page.locator('#landing-main').getByRole('link', { name: 'Bắt đầu ngay' }).first()).toHaveAttribute('href', '#register');

  if (testInfo.project.name === 'chromium-desktop') {
    const navCta = page.locator('header').getByRole('link', { name: 'Vào ứng dụng' }).first();
    await expect(navCta).toHaveAttribute('href', '#login');
    const barBox = await page.getByTestId('navbar-bar').boundingBox();
    const heroGridBox = await page.getByTestId('hero-grid').boundingBox();
    const logoBox = await page.locator('header a[href="#home"]').boundingBox();
    const navCtaBox = await navCta.boundingBox();
    const navBox = await page.locator('header nav[aria-label="Trang giới thiệu"]').boundingBox();
    expect(barBox).not.toBeNull();
    expect(heroGridBox).not.toBeNull();
    expect(logoBox).not.toBeNull();
    expect(navCtaBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(Math.abs(logoBox!.x - heroGridBox!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(navCtaBox!.x + navCtaBox!.width - (heroGridBox!.x + heroGridBox!.width))).toBeLessThanOrEqual(2);
    expect(barBox!.x).toBeLessThan(heroGridBox!.x - 10);
    expect(barBox!.x + barBox!.width).toBeGreaterThan(heroGridBox!.x + heroGridBox!.width + 10);
    expect(Math.abs(navBox!.x + navBox!.width / 2 - (barBox!.x + barBox!.width / 2))).toBeLessThanOrEqual(2);

    const rail = page.getByTestId('forest-scroll-rail');
    await expect(rail).toHaveCount(0);
    await page.locator('#experience').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(rail).toBeVisible();
    await expect(rail.getByRole('button', { name: 'Trợ lý Marten' })).toHaveAttribute('aria-current', 'location');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(rail).toHaveCount(0);

    const footer = page.locator('footer');
    const martenCard = footer.getByTestId('footer-marten-card');
    const grassTopButton = footer.getByTestId('footer-grass-top-button');
    await expect(martenCard).toBeVisible();
    await expect(grassTopButton).toBeVisible();
    await expect(grassTopButton).toHaveAttribute('aria-label', 'Về đầu trang');
    const martenCardBox = await martenCard.boundingBox();
    const grassTopBox = await grassTopButton.boundingBox();
    expect(martenCardBox).not.toBeNull();
    expect(grassTopBox).not.toBeNull();
    expect(grassTopBox!.width).toBeGreaterThanOrEqual(44);
    expect(grassTopBox!.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(grassTopBox!.y - martenCardBox!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(grassTopBox!.height - martenCardBox!.height)).toBeLessThanOrEqual(1);
    await expect(footer.getByRole('link', { name: 'Cách hoạt động' })).toHaveCount(0);
    await expect(footer.getByRole('link', { name: 'Trợ lý Marten' })).toHaveCount(0);
    await expect(footer.getByRole('link', { name: 'Câu hỏi thường gặp' })).toHaveCount(0);
    await expect(footer.getByRole('link', { name: 'Vào ứng dụng' })).toHaveCount(0);

    await page.evaluate(() => window.scrollTo(0, 0));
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
  const menuDialog = page.getByRole('dialog', { name: 'Menu Pyneath' });
  await expect(menuDialog).toBeVisible();
  await expect(menuDialog.getByRole('link', { name: 'Vào ứng dụng' })).toHaveAttribute('href', '#login');
  await page.keyboard.press('Escape');
  await expect(menuDialog).toBeHidden();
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
  const themePopover = page.getByRole('dialog', { name: 'Tùy chỉnh giao diện và bảng màu' });
  await themePopover.getByRole('button', { name: 'Tối', exact: true }).click();
  await themePopover.getByRole('button', { name: /Nordic Slate/ }).click();
  await page.keyboard.press('Escape');
  const darkResult = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(darkResult.violations, JSON.stringify(darkResult.violations, null, 2)).toEqual([]);

  await page.goto('/#login');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập vào Pyneath' })).toBeVisible();
  const loginA11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(loginA11y.violations, JSON.stringify(loginA11y.violations, null, 2)).toEqual([]);

  await page.goto('/#register');
  await expect(page.getByRole('heading', { level: 1, name: 'Tạo tài khoản Pyneath' })).toBeVisible();
  const registerA11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(registerA11y.violations, JSON.stringify(registerA11y.violations, null, 2)).toEqual([]);
});
