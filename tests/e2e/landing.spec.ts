import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const isLive = process.env.PYNEATH_E2E_LIVE === '1';

const anonymousSession = {
  authenticated: false,
  account: null,
  csrfToken: 'a'.repeat(64),
};

const mockedScenarios = {
  scenarios: [
    {
      id: 'S1_CLEAN_MATCH',
      code: 'S1',
      titleVi: 'S1: Khớp 3 chiều hoàn hảo (XML NĐ123 + PDF + PO + GRN)',
      subtitleVi: 'Hóa đơn điện tử ký số <DSCKS> khớp tuyệt đối PO & GRN',
      descriptionVi: 'XML NĐ123/TT78 có chữ ký số hợp lệ khớp 100% số lượng, đơn giá, VAT và STK.',
      expectedOutcomeVi: 'Hệ thống tự động đề xuất phê duyệt.',
      expectedStatus: 'proposed_approval',
      highlights: ['NĐ123 XML', '3-Way Match', 'Tự động duyệt'],
      files: [
        {
          filename: 'INV-2026-0001.xml',
          mimeType: 'application/xml',
          docType: 'invoice_xml',
          descriptionVi: 'Hóa đơn điện tử XML NĐ123/TT78',
          downloadPath: '/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml',
        },
      ],
    },
    {
      id: 'S2_PRICE_QTY_MISMATCH',
      code: 'S2',
      titleVi: 'S2: Lệch đơn giá & số lượng vượt dung sai PO/GRN',
      subtitleVi: 'Hóa đơn xuất vượt số lượng nhập kho & đơn giá vượt ngưỡng 2%',
      descriptionVi: 'Phát hiện chênh lệch số lượng và đơn giá vượt dung sai.',
      expectedOutcomeVi: 'Trạng thái discrepancy, AI soạn thư giải trình.',
      expectedStatus: 'discrepancy',
      highlights: ['3-Way Mismatch', 'Vượt dung sai'],
      files: [
        {
          filename: 'INV-2026-0002.xml',
          mimeType: 'application/xml',
          docType: 'invoice_xml',
          descriptionVi: 'Hóa đơn XML lệch đơn giá & số lượng',
          downloadPath: '/showcase/scenarios/S2_PRICE_QTY_MISMATCH/download/INV-2026-0002.xml',
        },
      ],
    },
    {
      id: 'S3_XML_PDF_TAMPER',
      code: 'S3',
      titleVi: 'S3: Gian lận chỉnh sửa PDF sai lệch XML ký số gốc',
      subtitleVi: 'PDF bị sửa tổng tiền & đổi STK so với XML gốc',
      descriptionVi: 'Đối chiếu chéo phát hiện XML-PDF Tamper.',
      expectedOutcomeVi: 'Cảnh báo CRITICAL: XML_PDF_TAMPER.',
      expectedStatus: 'fraud_flagged',
      highlights: ['Fraud Shield', 'XML vs PDF Tamper'],
      files: [
        {
          filename: 'INV-2026-0003-tampered.pdf',
          mimeType: 'application/pdf',
          docType: 'invoice_pdf',
          descriptionVi: 'Bản PDF bị chỉnh sửa',
          downloadPath: '/showcase/scenarios/S3_XML_PDF_TAMPER/download/INV-2026-0003-tampered.pdf',
        },
      ],
    },
    {
      id: 'S4_SCANNED_LOW_CONFIDENCE',
      code: 'S4',
      titleVi: 'S4: Hóa đơn scan mờ/nghiêng cần kế toán rà soát OCR (< 85%)',
      subtitleVi: 'Ảnh scan tiếng Việt kích hoạt khoanh vàng Bounding-Box',
      descriptionVi: 'Tesseract OCR trả về vùng dưới 85% cần rà soát.',
      expectedOutcomeVi: 'Trạng thái needs_review.',
      expectedStatus: 'needs_review',
      highlights: ['Tesseract vie+eng', 'OCR < 85%'],
      files: [
        {
          filename: 'INV-2026-0004-scan.png',
          mimeType: 'image/png',
          docType: 'invoice_image',
          descriptionVi: 'Ảnh scan độ tin cậy thấp',
          downloadPath: '/showcase/scenarios/S4_SCANNED_LOW_CONFIDENCE/download/INV-2026-0004-scan.png',
        },
      ],
    },
    {
      id: 'S5_BEC_RISKY_MST',
      code: 'S5',
      titleVi: 'S5: Cảnh báo BEC đổi tài khoản & MST Watchlist / sai checksum',
      subtitleVi: 'Phát hiện MST sai mod-11, thuộc Watchlist và STK lạ',
      descriptionVi: 'Ngăn chặn tấn công BEC và MST rủi ro.',
      expectedOutcomeVi: 'Cảnh báo CRITICAL: MST_WATCHLIST_HIT & BANK_ACCOUNT_CHANGED.',
      expectedStatus: 'fraud_flagged',
      highlights: ['BEC Shield', 'MST Watchlist'],
      files: [
        {
          filename: 'INV-2026-0005-bec.xml',
          mimeType: 'application/xml',
          docType: 'invoice_xml',
          descriptionVi: 'Hóa đơn XML chứa dấu hiệu BEC',
          downloadPath: '/showcase/scenarios/S5_BEC_RISKY_MST/download/INV-2026-0005-bec.xml',
        },
      ],
    },
    {
      id: 'S6_SEMANTIC_BUNDLED_ZIP',
      code: 'S6',
      titleVi: 'S6: Gói ZIP đa chứng từ & đối chiếu ngữ nghĩa Việt-Anh',
      subtitleVi: 'Giải nén ZIP & ghép dòng hàng tiếng Anh với PO tiếng Việt',
      descriptionVi: 'LangGraph Semantic Matcher đối chiếu song ngữ Việt-Anh.',
      expectedOutcomeVi: 'Khớp 3/3 dòng hàng theo ngữ nghĩa.',
      expectedStatus: 'proposed_approval',
      highlights: ['ZIP Auto-Bundle', 'LangGraph Semantic'],
      files: [
        {
          filename: 'bundle-S6-semantic.zip',
          mimeType: 'application/zip',
          docType: 'supporting_doc',
          descriptionVi: 'Gói chứng từ ZIP đa tệp',
          downloadPath: '/showcase/scenarios/S6_SEMANTIC_BUNDLED_ZIP/download/bundle-S6-semantic.zip',
        },
      ],
    },
  ],
};

const VIEWPORTS = [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'laptop-1280', width: 1280, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
] as const;

const VISUAL_QA_DIR = path.resolve('.openai/playwright-results/visual-qa');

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

async function assertNoBrokenImages(page: Page, contextLabel: string) {
  const brokenImages = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter(img => !img.complete || img.naturalWidth === 0)
      .map(img => img.getAttribute('src') ?? img.alt ?? 'unknown-img'),
  );
  expect(brokenImages, `Broken images on ${contextLabel}: ${brokenImages.join(', ')}`).toEqual([]);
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
  if (!isLive) {
    await page.route('**/api/v1/auth/session', route => route.fulfill({ json: anonymousSession }));
    await page.route('**/api/v1/showcase/scenarios', route => route.fulfill({ json: mockedScenarios }));
  }
});

test('landing verifies Pyneath B2B reconciliation #home, skip-link, zero demo/legacy jargon, single footer #demo link, and #login/#register/#demo flows', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto('/#home');
  await expect(page).toHaveTitle('Pyneath — Đối chiếu Hóa đơn & Chứng từ B2B');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { level: 1, name: /Đối chiếu hóa đơn 3 chiều/ })).toBeVisible();

  // Real B2B product CTAs to #register & #login
  const ctaRegister = page.getByTestId('hero-cta-register');
  const ctaLogin = page.getByTestId('hero-cta-login');
  await expect(ctaRegister).toBeVisible();
  await expect(ctaRegister).toContainText('Đăng ký doanh nghiệp');
  await expect(ctaRegister).toHaveAttribute('href', '#register');
  await expect(ctaLogin).toBeVisible();
  await expect(ctaLogin).toContainText('Đăng nhập');
  await expect(ctaLogin).toHaveAttribute('href', '#login');

  // Zero demo/guest buttons & zero legacy chess/VIN-02 jargon
  for (const legacyTestId of [
    'demo-student-btn',
    'demo-instructor-btn',
    'quick-demo-details',
    'open-guest-mode-btn',
    'guest-name-input',
    'guest-play-btn',
  ]) {
    await expect(page.getByTestId(legacyTestId)).toHaveCount(0);
  }

  const bodyText = await page.locator('body').innerText();
  expect(bodyText).not.toMatch(/\b(?:VIN-02|BKT|ZPD|Guardrail|SymPy|Eedi)\b/i);
  expect(bodyText).not.toMatch(/CHESS-/i);
  expect(bodyText).not.toMatch(/Cờ\s*Vua/i);
  expect(bodyText).not.toMatch(/(?:Học\s*viên|Huấn\s*luyện\s*viên)/i);

  // Single discreet public footer link to #demo
  const footerDemoLinks = page.locator('footer a[href="#demo"]');
  await expect(footerDemoLinks).toHaveCount(1);
  await expect(page.getByTestId('footer-demo-link')).toBeVisible();
  await expect(page.getByTestId('footer-demo-link')).toContainText('Trải nghiệm bộ chứng từ mẫu');

  // Keyboard skip-link must focus #landing-main
  const skipLink = page.getByRole('link', { name: 'Đến nội dung chính' });
  if (testInfo.project.name === 'chromium-desktop') {
    await page.keyboard.press('Tab');
  } else {
    await skipLink.focus();
  }
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#landing-main')).toBeFocused();

  // FAQ accordion interactivity
  const faqBtn = page.getByRole('button', { name: /Cơ chế đối chiếu 3 chiều/ });
  await expect(faqBtn).toHaveAttribute('aria-expanded', 'false');
  await faqBtn.click();
  await expect(faqBtn).toHaveAttribute('aria-expanded', 'true');

  await assertNoHorizontalOverflow(page, '#home');
  await assertNoBrokenImages(page, '#home');

  // Navigate to #login and verify zero demo/guest buttons
  await ctaLogin.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Pyneath' })).toBeVisible();
  await expect(page.getByTestId('auth-submit-btn')).toBeVisible();
  for (const forbidden of ['demo-student-btn', 'demo-instructor-btn', 'quick-demo-details', 'open-guest-mode-btn', 'init-eval-org-btn']) {
    await expect(page.getByTestId(forbidden)).toHaveCount(0);
  }
  expect(await page.locator('body').innerText()).not.toMatch(/Trải nghiệm nhanh|Chơi nhanh|Khách/i);

  // Switch to #register and verify zero demo/guest buttons
  const authTabs = page.getByRole('navigation', { name: 'Chọn hình thức xác thực' });
  await authTabs.getByRole('link', { name: 'Đăng ký doanh nghiệp' }).click();
  await expect(authTabs.getByRole('link', { name: 'Đăng ký doanh nghiệp' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng ký Doanh nghiệp & Quản trị viên' })).toBeVisible();
  await expect(page.getByTestId('init-eval-org-btn')).toHaveCount(0);
  await expect(page.getByTestId('quick-demo-details')).toHaveCount(0);

  // Navigate via public footer link from #home to standalone #demo showcase
  await page.goto('/#home');
  await page.getByTestId('footer-demo-link').click();
  await expect(page.getByRole('heading', { level: 1, name: /Trải nghiệm Bộ Chứng từ Mẫu/ })).toBeVisible();
  await expect(page.getByTestId('init-eval-org-btn')).toBeVisible();
  for (const scenarioId of [
    'S1_CLEAN_MATCH',
    'S2_PRICE_QTY_MISMATCH',
    'S3_XML_PDF_TAMPER',
    'S4_SCANNED_LOW_CONFIDENCE',
    'S5_BEC_RISKY_MST',
    'S6_SEMANTIC_BUNDLED_ZIP',
  ]) {
    await expect(page.getByTestId(`scenario-card-${scenarioId}`)).toBeVisible();
  }

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
});

test('public routes (#home, #login, #register, #demo) have zero overflow, zero broken images, and zero Axe WCAG AA violations across 1440x900, 1280x800, 390x844', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Deterministic axe accessibility pass across viewports');

  fs.mkdirSync(VISUAL_QA_DIR, { recursive: true });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));

  const routes = [
    { slug: 'home', hash: '/#home', readySelector: 'h1#lp-title' },
    { slug: 'login', hash: '/#login', readySelector: 'h1:has-text("Đăng nhập Pyneath")' },
    { slug: 'register', hash: '/#register', readySelector: 'h1:has-text("Đăng ký Doanh nghiệp")' },
    { slug: 'demo', hash: '/#demo', readySelector: '[data-testid="scenario-card-S6_SEMANTIC_BUNDLED_ZIP"]' },
  ] as const;

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const route of routes) {
      await page.goto(route.hash);
      await expect(page.locator(route.readySelector)).toBeVisible();
      await assertNoHorizontalOverflow(page, `${route.hash} @ ${vp.name}`);
      await assertNoBrokenImages(page, `${route.hash} @ ${vp.name}`);
      await page.screenshot({
        path: path.join(VISUAL_QA_DIR, `${route.slug}-${vp.name}.png`),
        fullPage: false,
      });
      await runAxeWcagAA(page, `${route.hash} @ ${vp.name}`);
    }
  }

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
});
