import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const API = (process.env.VERUNE_E2E_API_URL ?? 'http://127.0.0.1:8081/api/v1').replace(/\/$/, '');
export function registerOnboardingTests() {
test('Verune registration, real setup progress, policy review and durable first receipt', async ({ page }, info) => {
  test.skip(process.env.VERUNE_E2E_LIVE !== '1' || info.project.name !== 'chromium-desktop', 'Requires the real local stack');
  test.setTimeout(150_000);
  // The serial P04–P06 journey immediately before this uses the same real API/IP.
  // Give its 20-request authentication window time to expire; keep production limits unchanged.
  await test.step('Respect the preceding authentication rate window', async () => {
    await new Promise(resolve => setTimeout(resolve, 61_000));
  });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#register');
  await page.getByLabel('Tên doanh nghiệp', { exact: true }).fill('P07 Live ' + randomUUID().slice(0,8));
  await page.getByLabel('Mã số thuế', { exact: false }).fill('bad-tax-code');
  await page.getByTestId('auth-submit-btn').click();
  await expect(page.getByLabel('Mã số thuế', { exact: false })).toBeFocused();
  await expect(page.getByText('Mã số thuế phải gồm 10 chữ số hoặc dạng 10-3 chữ số.', { exact: true })).toBeVisible();
  await page.getByLabel('Mã số thuế', { exact: false }).fill('0100109106'); await page.getByTestId('auth-submit-btn').click();
  const email = 'p07-' + randomUUID() + '@live.test', password = 'Verune-live-password-16c';
  await page.getByLabel('Họ và tên Quản trị viên', { exact: true }).fill('Admin Live P07');
  await page.getByLabel('Email công việc', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('wrong-password');
  await page.getByTestId('auth-submit-btn').click(); await expect(page.getByText('Mật khẩu xác nhận chưa khớp.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Quay lại thông tin doanh nghiệp' }).click();
  await expect(page.getByLabel('Mã số thuế', { exact: false })).toHaveValue('0100109106');
  await page.getByTestId('auth-submit-btn').click(); await expect(page.getByLabel('Email công việc', { exact: true })).toHaveValue(email);
  await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(password);
  const registered = page.waitForResponse(r => r.url().endsWith('/auth/register') && r.request().method() === 'POST');
  await page.getByTestId('auth-submit-btn').click(); const response = await registered; expect(response.status()).toBe(201); const session = await response.json();
  const headers = { authorization: 'Bearer ' + session.bearerToken };
  await page.waitForURL('**/#expenses');
  await page.goto('/#admin/metrics');
  const checklist = page.getByTestId('onboarding-checklist'); await expect(checklist).toContainText('1/5 bước hoàn tất');
  await checklist.getByRole('button', { name: 'Để sau', exact: true }).click();
  await expect(checklist.getByRole('button', { name: 'Tiếp tục thiết lập', exact: true })).toBeVisible();
  await page.reload();
  await expect(checklist.getByRole('button', { name: 'Tiếp tục thiết lập', exact: true })).toBeVisible();
  await checklist.getByRole('button', { name: 'Tiếp tục thiết lập', exact: true }).click();
  await checklist.getByRole('button', { name: 'Xem chính sách đối chiếu', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Ngưỡng OCR bắt buộc');
  await page.getByRole('button', { name: 'Tôi đã xem chính sách này', exact: true }).click(); await expect(checklist).toContainText('2/5 bước hoàn tất');
  expect((await page.request.post(API + '/admin/users', { headers, data: { email: 'staff-' + randomUUID() + '@live.test', password, fullName: 'Kế toán Live', role: 'accountant' } })).status()).toBe(201);
  const xmlResponse = await page.request.get(API + '/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml'); expect(xmlResponse.ok()).toBeTruthy();
  const xml = await xmlResponse.text(), sellerTax = xml.match(/<NBan>[\s\S]*?<MST>([^<]+)<\/MST>/)?.[1]; expect(sellerTax).toBeTruthy();
  expect((await page.request.post(API + '/reconciliation/vendors', { headers, data: { code: 'LIVE-P07', name: 'Nhà cung cấp Live P07', email: 'vendor@live.test', taxCode: sellerTax } })).status()).toBe(201);
  let draft = (await (await page.request.post(API + '/reconciliation/upload-drafts', { headers, data: { mode: 'automatic' } })).json()).draft;
  const file = await page.request.post(API + '/reconciliation/upload-drafts/' + draft.id + '/files', { headers, multipart: { expectedRevision: String(draft.revision), files: { name: 'P07-live.xml', mimeType: 'application/xml', buffer: Buffer.from(xml.replace(/<SHDon>[^<]*<\/SHDon>/, '<SHDon>P07-' + Date.now() + '</SHDon>')) } } });
  expect(file.status()).toBe(201); draft = (await file.json()).draft;
  await page.reload(); await expect(checklist).toContainText('4/5 bước hoàn tất');
  expect((await page.request.get(API + '/admin/onboarding', { headers })).status()).toBe(200);
  draft = (await (await page.request.post(API + '/reconciliation/upload-drafts/' + draft.id + '/preview', { headers, data: { expectedRevision: draft.revision } })).json()).draft;
  expect(draft.groups[0].errors).toEqual([]);
  const confirmed = await page.request.post(API + '/reconciliation/upload-drafts/' + draft.id + '/confirm', { headers, data: { expectedRevision: draft.revision, groupIds: [draft.groups[0].id], operationId: randomUUID() } });
  expect(confirmed.status()).toBe(200);
  await expect.poll(async () => (await (await page.request.get(API + '/reconciliation/upload-drafts/' + draft.id, { headers })).json()).draft.jobs[0].state, { timeout: 90_000, intervals: [1000,2000] }).toBe('accepted');
  await page.reload(); await expect(checklist).toContainText('5/5 bước hoàn tất');
  await expect(checklist).toContainText('Doanh nghiệp đã sẵn sàng');
  for (const width of [1366,768,390,360]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true); }
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze(); expect(axe.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('two-step registration recovers when the committed HTTP response is lost', async ({ page }, info) => {
  test.skip(process.env.VERUNE_E2E_LIVE !== '1' || info.project.name !== 'chromium-desktop', 'Requires real registration');
  await page.goto('/#register');
  await page.getByLabel('Tên doanh nghiệp', { exact: true }).fill('P07 Lost Response ' + randomUUID().slice(0,8));
  await page.getByLabel('Mã số thuế', { exact: false }).fill('0100109106'); await page.getByTestId('auth-submit-btn').click();
  await page.getByLabel('Họ và tên Quản trị viên', { exact: true }).fill('Admin Recovery');
  await page.getByLabel('Email công việc', { exact: true }).fill('lost-' + randomUUID() + '@live.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Verune-recovery-password'); await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('Verune-recovery-password');
  let creates = 0;
  await page.route('**/auth/register', async route => {
    creates++; const committed = await route.fetch(); expect(committed.status()).toBe(201);
    // Preserve the genuine Set-Cookie, but replace the body to simulate a truncated response.
    await route.fulfill({ response: committed, body: '{truncated' });
  });
  await page.getByTestId('auth-submit-btn').click();
  await page.waitForURL('**/#expenses');
  await page.goto('/#admin/metrics');
  await expect(page.getByTestId('onboarding-checklist')).toContainText('1/5 bước hoàn tất'); expect(creates).toBe(1);
});

}
