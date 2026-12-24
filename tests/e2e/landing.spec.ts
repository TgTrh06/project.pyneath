import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const isLive = process.env.VERUNE_E2E_LIVE === '1';

const anonymousSession = {
  authenticated: false,
  account: null,
  csrfToken: 'a'.repeat(64),
};

const mockedSamples = {
  samples: [
    {
      id: 'SAMPLE_CLEAN_XML',
      titleVi: 'Hóa đơn XML NĐ123 khớp chuẩn',
      subtitleVi: 'XML ký số hợp lệ khớp 8/8 trường dữ liệu',
      category: 'clean',
      filename: 'sample-clean.xml',
      mimeType: 'application/xml',
      expectedSubtotalVnd: 20_000_000,
      expectedVatVnd: 2_000_000,
      expectedTotalVnd: 22_000_000,
      vendorTaxCode: '0312456782',
      buyerTaxCode: '0109998888',
    },
    {
      id: 'SAMPLE_AMOUNT_MISMATCH_PDF',
      titleVi: 'Hóa đơn PDF lệch số tiền thanh toán',
      subtitleVi: 'Tổng tiền trên PDF cao hơn dự kiến',
      category: 'mismatch',
      filename: 'sample-mismatch.pdf',
      mimeType: 'application/pdf',
      expectedSubtotalVnd: 15_000_000,
      expectedVatVnd: 1_500_000,
      expectedTotalVnd: 16_500_000,
      vendorTaxCode: '0312456782',
      buyerTaxCode: '0109998888',
    },
    {
      id: 'SAMPLE_MISSING_SIG_XML',
      titleVi: 'Hóa đơn XML thiếu chữ ký số',
      subtitleVi: 'Kích hoạt cảnh báo Fraud Shield MISSING_DIGITAL_SIGNATURE',
      category: 'fraud',
      filename: 'sample-missing-sig.xml',
      mimeType: 'application/xml',
      expectedSubtotalVnd: 12_000_000,
      expectedVatVnd: 1_200_000,
      expectedTotalVnd: 13_200_000,
      vendorTaxCode: '0100109106',
      buyerTaxCode: '0109998888',
    },
    {
      id: 'SAMPLE_RISKY_MST_SCAN',
      titleVi: 'Ảnh scan PNG thuộc Watchlist MST rủi ro',
      subtitleVi: 'Kích hoạt cảnh báo MST_WATCHLIST_HIT',
      category: 'fraud',
      filename: 'sample-risky-mst.png',
      mimeType: 'image/png',
      expectedSubtotalVnd: 10_000_000,
      expectedVatVnd: 1_000_000,
      expectedTotalVnd: 11_000_000,
      vendorTaxCode: '0312345679',
      buyerTaxCode: '0109998888',
    },
  ],
};

test.beforeEach(async ({ page }) => {
  if (!isLive) {
    await page.route('**/api/v1/auth/session', route => route.fulfill({ json: anonymousSession }));
    await page.route('**/api/v1/demo/config', route => route.fulfill({ json: { demoMode: false, accounts: [] } }));
    await page.route('**/api/v1/demo/samples', route => route.fulfill({ json: mockedSamples }));
  }
});

test('unauthenticated users land directly on enterprise login and can open standalone #demo sandbox', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Verune' })).toBeVisible();
  await expect(page.locator('input[name="email"]')).toBeVisible();
  await expect(page.locator('input[name="password"]')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Đăng ký doanh nghiệp');

  await page.getByRole('button', { name: /Trải nghiệm OCR/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Trải nghiệm trực tiếp OCR 8 trường/ })).toBeVisible();
  await expect(page.getByTestId('demo-run-SAMPLE_CLEAN_XML')).toBeVisible();
  await expect(page.getByTestId('demo-run-SAMPLE_RISKY_MST_SCAN')).toBeVisible();
});

test('#login and #demo pass Axe WCAG AA accessibility checks', async ({ page }) => {
  for (const hash of ['/#login', '/#demo']) {
    await page.goto(hash);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(result.violations, `WCAG AA violations on ${hash}`).toEqual([]);
  }
});
