import { expect, test } from '@playwright/test';

test('live database + API neuro-symbolic demo seed and pilot evaluation roundtrip', async ({ page }, testInfo) => {
  test.skip(process.env.PYNEATH_E2E_LIVE !== '1', 'Requires explicitly authorized live API and PostgreSQL instance');
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Single disposable live roundtrip');

  await page.goto('/#register');
  const email = `e2e-pilot-${Date.now()}@example.test`;
  const password = 'E2e-disposable-password-2026';
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByLabel('Nhập lại mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Giờ địa phương của bạn.' })).toBeVisible();
  await page.getByLabel('Múi giờ IANA').fill('Asia/Ho_Chi_Minh');
  await page.getByRole('button', { name: 'Xác nhận múi giờ' }).click();

  await page.goto('/#projects');
  await expect(page.getByRole('button', { name: 'Nạp dữ liệu mẫu Khóa luận' })).toBeVisible();
  await page.getByRole('button', { name: 'Nạp dữ liệu mẫu Khóa luận' }).click();
  await expect(page.getByText('Tổng hợp tài liệu nền (LangGraph, RRF, CP-SAT)').first()).toBeVisible();

  await page.goto('/#dashboard');
  await expect(page.getByRole('button', { name: 'Gửi đánh giá Pilot' })).toBeVisible();
  await page.getByRole('button', { name: 'Gửi đánh giá Pilot' }).click();
  await expect(page.getByText(/Đã ghi nhận đánh giá Pilot/)).toBeVisible();
});
