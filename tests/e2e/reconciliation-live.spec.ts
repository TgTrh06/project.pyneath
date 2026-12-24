import { registerOnboardingTests } from './onboarding-live';
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const isLive = process.env.VERUNE_E2E_LIVE === '1';

const WEB_ORIGIN = 'http://127.0.0.1:4173';
const API_BASE = (process.env.VERUNE_E2E_API_URL || `${WEB_ORIGIN}/api/v1`).replace(/\/+$/, '');
const VISUAL_QA_DIR = path.resolve('.openai/playwright-results/visual-qa');

const VIEWPORTS = [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'laptop-1280', width: 1280, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
] as const;

interface RoleAccount {
  role: 'admin' | 'accountant' | 'vendor';
  email: string;
  password: string;
  fullName: string;
  vendorId: string | null;
}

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

async function apiLogin(
  playwright: typeof import('@playwright/test')['request'],
  email: string,
  password: string,
): Promise<{ ctx: APIRequestContext; bearerToken: string }> {
  const ctx = await playwright.newContext();
  const sessRes = await ctx.get(`${API_BASE}/auth/session`);
  expect(sessRes.status()).toBe(200);
  const sessJson = (await sessRes.json()) as { csrfToken: string };

  const loginRes = await ctx.post(`${API_BASE}/auth/login`, {
    headers: {
      origin: WEB_ORIGIN,
      'x-xsrf-token': sessJson.csrfToken,
    },
    data: { email, password },
  });
  expect(loginRes.status(), `API login failed for ${email}: ${await loginRes.text()}`).toBe(200);
  const loginJson = (await loginRes.json()) as { bearerToken?: string };
  expect(loginJson.bearerToken).toMatch(/^[a-f0-9]{64}$/);
  return { ctx, bearerToken: loginJson.bearerToken! };
}

async function switchAdminSpace(page: Page, space: 'management' | 'approval') {
  const compact = page.getByRole('button', { name: 'Chuyển không gian làm việc' });
  if (await compact.isVisible()) await compact.click();
  await page.getByTestId('workspace-' + space).click();
}

const privateReads=new WeakMap<Page,Set<import('@playwright/test').Request>>();
function trackPrivateReads(page:Page){
  if(privateReads.has(page))return;const pending=new Set<import('@playwright/test').Request>();privateReads.set(page,pending);
  page.on('request',request=>{if(request.method()==='GET'&&request.url().includes('/api/v1/reconciliation/'))pending.add(request);});
  page.on('requestfinished',request=>pending.delete(request));page.on('requestfailed',request=>pending.delete(request));
}
async function uiLogin(page: Page, email: string, password: string, expectedHash: string) {
  trackPrivateReads(page);
  await page.goto('/#login');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng nhập Verune' })).toBeVisible();
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByTestId('auth-submit-btn').click();
  await page.waitForURL(url => url.hash.startsWith(expectedHash), { timeout: 15_000 });
}

async function uiLogout(page: Page) {
  // Finish refreshes triggered by the previous action before intentionally revoking this account.
  await expect.poll(()=>privateReads.get(page)?.size??0,{timeout:15000}).toBe(0);
  const logoutPromise = page.waitForResponse(
    res => res.url().includes('/auth/logout') && res.request().method() === 'POST',
  );
  await page.getByTestId('user-menu-trigger').click();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await logoutPromise;
  await page.waitForURL(url => url.hash === '#home' || url.hash === '#login', { timeout: 10_000 });
}

test.describe('Verune Live Stack Reconciliation E2E', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!isLive, 'Live stack E2E tests require VERUNE_E2E_LIVE=1');

  test('full end-to-end flow: /#demo samples, eval org init, RBAC 401/403, S1-S6 upload & SSE, v1->v2 & clarification, OCR review, Maker-Checker, SHA-256 chain verify/export, metrics & WCAG AA', async ({
    page,
    playwright,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Full stateful live stack E2E runs on chromium-desktop');
    test.setTimeout(180_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', err => pageErrors.push(err.message));

    // ------------------------------------------------------------------
    // 1. Visit /#demo, verify all 6 scenarios & download real sample files
    // ------------------------------------------------------------------
    await page.goto('/#demo');
    await expect(page.getByRole('heading', { level: 1, name: /Bộ Chứng từ Mẫu/ })).toBeVisible();

    const scenarioIds = [
      'S1_CLEAN_MATCH',
      'S2_PRICE_QTY_MISMATCH',
      'S3_XML_PDF_TAMPER',
      'S4_SCANNED_LOW_CONFIDENCE',
      'S5_BEC_RISKY_MST',
      'S6_SEMANTIC_BUNDLED_ZIP',
    ] as const;

    for (const id of scenarioIds) {
      await expect(page.getByTestId(`scenario-card-${id}`)).toBeVisible();
    }

    const downloadFile = async (scenarioId: string, filename: string): Promise<Buffer> => {
      const res = await page.request.get(
        `${API_BASE}/showcase/scenarios/${encodeURIComponent(scenarioId)}/download/${encodeURIComponent(filename)}`,
      );
      expect(res.status(), `Failed downloading ${scenarioId}/${filename}`).toBe(200);
      return Buffer.from(await res.body());
    };

    const s1Xml = await downloadFile('S1_CLEAN_MATCH', 'INV-2026-0001.xml');
    expect(s1Xml.toString('utf8')).toContain('<HDon>');
    expect(s1Xml.toString('utf8')).toContain('<DSCKS>');

    const s1Pdf = await downloadFile('S1_CLEAN_MATCH', 'INV-2026-0001.pdf');
    expect(s1Pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const s1Po = await downloadFile('S1_CLEAN_MATCH', 'PO-2026-001.pdf');
    const s1Grn = await downloadFile('S1_CLEAN_MATCH', 'GRN-2026-001.pdf');

    const s2Xml = await downloadFile('S2_PRICE_QTY_MISMATCH', 'INV-2026-0002.xml');
    const s2Pdf = await downloadFile('S2_PRICE_QTY_MISMATCH', 'INV-2026-0002.pdf');

    const s3Xml = await downloadFile('S3_XML_PDF_TAMPER', 'INV-2026-0003.xml');
    const s3Pdf = await downloadFile('S3_XML_PDF_TAMPER', 'INV-2026-0003-tampered.pdf');

    const s4Png = await downloadFile('S4_SCANNED_LOW_CONFIDENCE', 'INV-2026-0004-scan.png');
    expect([...s4Png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    const s4Pdf = await downloadFile('S4_SCANNED_LOW_CONFIDENCE', 'INV-2026-0004-scan.pdf');
    expect(s4Pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const s5Xml = await downloadFile('S5_BEC_RISKY_MST', 'INV-2026-0005-bec.xml');
    const s5Pdf = await downloadFile('S5_BEC_RISKY_MST', 'INV-2026-0005-bec.pdf');

    const s6Zip = await downloadFile('S6_SEMANTIC_BUNDLED_ZIP', 'bundle-S6-semantic.zip');
    expect([...s6Zip.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);

    // ------------------------------------------------------------------
    // 2. Initialize Evaluation Organization & capture 3 role credentials
    // ------------------------------------------------------------------
    const evalOrgPromise = page.waitForResponse(
      res => res.url().includes('/showcase/evaluation-org') && res.request().method() === 'POST',
    );
    await page.getByTestId('init-eval-org-btn').click();
    const evalOrgRes = await evalOrgPromise;
    expect(evalOrgRes.status()).toBeLessThan(300);
    const evalOrgJson = (await evalOrgRes.json()) as {
      organizationId: string;
      accounts: RoleAccount[];
    };
    await expect(page.getByTestId('eval-org-credentials')).toBeVisible();

    const adminAcct = evalOrgJson.accounts.find(a => a.role === 'admin')!;
    const accountantAcct = evalOrgJson.accounts.find(a => a.role === 'accountant')!;
    const vendorAcct = evalOrgJson.accounts.find(a => a.role === 'vendor')!;
    expect(adminAcct).toBeTruthy();
    expect(accountantAcct).toBeTruthy();
    expect(vendorAcct).toBeTruthy();
    expect(vendorAcct.vendorId).toBeTruthy();

    await expect(page.getByTestId('eval-org-credentials')).toContainText(adminAcct.email);
    await expect(page.getByTestId('eval-org-credentials')).toContainText(accountantAcct.email);
    await expect(page.getByTestId('eval-org-credentials')).toContainText(vendorAcct.email);

    // ------------------------------------------------------------------
    // 3. Verify RBAC isolation via API (401 unauthenticated, 403 cross-role)
    // ------------------------------------------------------------------
    const anonCtx = await playwright.request.newContext();
    expect((await anonCtx.get(`${API_BASE}/reconciliation/bundles`)).status()).toBe(401);
    expect((await anonCtx.get(`${API_BASE}/reconciliation/audit-events`)).status()).toBe(401);
    expect((await anonCtx.get(`${API_BASE}/admin/users`)).status()).toBe(401);
    await anonCtx.dispose();

    const vendorApi = await apiLogin(playwright.request, vendorAcct.email, vendorAcct.password);
    const accountantApi = await apiLogin(playwright.request, accountantAcct.email, accountantAcct.password);
    const adminApi = await apiLogin(playwright.request, adminAcct.email, adminAcct.password);

    const authHeaders = (token: string) => ({ authorization: `Bearer ${token}` });

    // Vendor blocked from internal accountant/admin endpoints (403)
    expect((await vendorApi.ctx.get(`${API_BASE}/reconciliation/vendors`, { headers: authHeaders(vendorApi.bearerToken) })).status()).toBe(403);
    expect((await vendorApi.ctx.get(`${API_BASE}/reconciliation/audit-events`, { headers: authHeaders(vendorApi.bearerToken) })).status()).toBe(403);
    expect((await vendorApi.ctx.get(`${API_BASE}/reconciliation/metrics`, { headers: authHeaders(vendorApi.bearerToken) })).status()).toBe(403);
    expect((await vendorApi.ctx.get(`${API_BASE}/admin/users`, { headers: authHeaders(vendorApi.bearerToken) })).status()).toBe(403);
    expect(
      (
        await vendorApi.ctx.post(`${API_BASE}/reconciliation/mst-watchlist`, {
          headers: authHeaders(vendorApi.bearerToken),
          data: { taxCode: '0312345678', companyName: 'Test', riskLevel: 'high', reason: 'RBAC test' },
        })
      ).status(),
    ).toBe(403);

    // Accountant blocked from Checker/Admin CRUD & audit verify/export (403)
    expect(
      (
        await accountantApi.ctx.post(`${API_BASE}/reconciliation/vendors`, {
          headers: authHeaders(accountantApi.bearerToken),
          data: { code: 'V-X', name: 'Vendor X', taxCode: '0312345678', email: 'x@example.com' },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await accountantApi.ctx.post(`${API_BASE}/reconciliation/audit-events/verify`, {
          headers: authHeaders(accountantApi.bearerToken),
          data: {},
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await accountantApi.ctx.get(`${API_BASE}/reconciliation/audit-events/export?format=csv`, {
          headers: authHeaders(accountantApi.bearerToken),
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await accountantApi.ctx.post(`${API_BASE}/admin/users`, {
          headers: authHeaders(accountantApi.bearerToken),
          data: {
            email: 'unauth@eval.verune.local',
            fullName: 'Should Fail',
            password: 'Password123456!',
            role: 'accountant',
          },
        })
      ).status(),
    ).toBe(403);

    // ------------------------------------------------------------------
    // 4. Vendor UI login (#vendor/bundles), footer #demo link hidden, upload S1/S3/S4/S5 + SSE + v1->v2
    //    and Accountant uploads S2 & S6 (.zip) for vendorNetwork/vendorSemantic
    // ------------------------------------------------------------------
    await uiLogin(page, vendorAcct.email, vendorAcct.password, '#vendor');
    await page.goto('/#vendor/bundles');
    await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ đã nộp' })).toBeVisible();

    // Confirm #demo footer link is completely hidden after login (both in portal and on #home)
    await expect(page.getByTestId('footer-demo-link')).toHaveCount(0);
    await page.goto('/#home');
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.getByTestId('footer-demo-link')).toHaveCount(0);
    await page.goto('/#vendor/bundles');
    await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ đã nộp' })).toBeVisible();

    // Helper to upload via #vendor/upload UI and capture created bundle ID
    const uploadViaVendorUi = async (
      files: Array<{ name: string; mimeType: string; buffer: Buffer }>,
      checkSse = false,
    ): Promise<string> => {
      if (!page.url().includes('#vendor/upload')) {
        await page.goto('/#vendor/upload');
        await expect(page.getByRole('heading', { level: 1, name: 'Nộp chứng từ mới' })).toBeVisible();
      }
      const uploadResPromise = page.waitForResponse(res => /upload-drafts\/[^/]+\/files$/.test(res.url()) && res.request().method() === 'POST');
      await page.getByTestId('vendor-upload-files').setInputFiles(files);
      const uploadRes=await uploadResPromise;expect(uploadRes.status(),await uploadRes.text()).toBeLessThan(300);
      const {draft}=await uploadRes.json();const first=draft.groups[0];
      // This fixture contains one known invoice. Explicitly assign its supporting files; ambiguous files are never silently grouped.
      for(const f of draft.files.filter((f:{id:string})=>!first.fileIds.includes(f.id))){
        const owner=draft.groups.find((g:{fileIds:string[]})=>g.fileIds.includes(f.id));
        await page.getByRole('combobox',{name:owner?`Chuyển tệp ${f.filename}`:`Phân loại ${f.filename}`,exact:true}).click();
        const saved=page.waitForResponse(r=>r.url().endsWith(`/upload-drafts/${draft.id}`)&&r.request().method()==='PATCH');
        await page.getByRole('option',{name:first.label,exact:true}).click();expect((await saved).status()).toBe(200);
      }
      const reason=page.getByLabel('Lý do thay thế',{exact:true});if(await reason.count()){const saved=page.waitForResponse(r=>r.url().endsWith(`/upload-drafts/${draft.id}`)&&r.request().method()==='PATCH');await reason.fill('Bổ sung phiên nguồn đã kiểm tra lại');await reason.press('Tab');await saved;}
      await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();
      await expect(page.getByRole('checkbox',{name:`Chọn ${first.label}`,exact:true})).toBeEnabled();
      await page.getByRole('checkbox',{name:`Chọn ${first.label}`,exact:true}).check();
      await page.getByTestId('vendor-upload-submit').click();
      await page.getByRole('dialog').getByRole('button',{name:'Xác nhận nộp',exact:true}).click();
      await expect(page.getByRole('button',{name:'Mở hồ sơ đã tiếp nhận',exact:true}).first()).toBeVisible({timeout:30000});
      if(checkSse)await expect(page.getByText('Đã tiếp nhận',{exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Mở hồ sơ đã tiếp nhận',exact:true}).first().click();
      await page.waitForURL(url=>url.hash.startsWith('#vendor/bundles/'));
      const id=page.url().split('/').at(-1)!;
      await page.goto('/#vendor/bundles');
      await expect(page.getByRole('heading',{level:1,name:'Hồ sơ đã nộp'})).toBeVisible();return id;
    };

    // S1 Clean Match via Vendor UI + check SSE progress card
    const s1BundleId = await uploadViaVendorUi(
      [
        { name: 'INV-2026-0001.xml', mimeType: 'application/xml', buffer: s1Xml },
        { name: 'INV-2026-0001.pdf', mimeType: 'application/pdf', buffer: s1Pdf },
        { name: 'PO-2026-001.pdf', mimeType: 'application/pdf', buffer: s1Po },
        { name: 'GRN-2026-001.pdf', mimeType: 'application/pdf', buffer: s1Grn },
      ],
      true,
    );
    await expect(page.getByTestId(`vendor-bundle-${s1BundleId}`)).toContainText('Đang chờ doanh nghiệp');

    // S3 XML-vs-PDF Tamper via Vendor UI
    const s3BundleId = await uploadViaVendorUi([
      { name: 'INV-2026-0003.xml', mimeType: 'application/xml', buffer: s3Xml },
      { name: 'INV-2026-0003-tampered.pdf', mimeType: 'application/pdf', buffer: s3Pdf },
    ]);
    await expect(page.getByTestId(`vendor-bundle-${s3BundleId}`)).toContainText('Đang xác minh thông tin');

    // S4 Scanned Low-Confidence via Vendor UI
    const s4BundleId = await uploadViaVendorUi([
      { name: 'INV-2026-0004-scan.png', mimeType: 'image/png', buffer: s4Png },
      { name: 'INV-2026-0004-scan.pdf', mimeType: 'application/pdf', buffer: s4Pdf },
    ]);
    await expect(page.getByTestId(`vendor-bundle-${s4BundleId}`)).toContainText('Cần rà soát OCR');

    // S5 BEC & MST Watchlist via Vendor UI
    // Smart Upload blocks a claimed vendor/tax mismatch before confirmation. Keep the legacy ingestion
    // regression to verify existing risky records still enter the Admin verification workflow.
    const s5Form=new FormData();for(const f of [{name:'INV-2026-0005.xml',mimeType:'application/xml',buffer:s5Xml},{name:'INV-2026-0005-bec.pdf',mimeType:'application/pdf',buffer:s5Pdf}])s5Form.append('files',new Blob([new Uint8Array(f.buffer)],{type:f.mimeType}),f.name);
    const s5Legacy=await fetch(`${API_BASE}/reconciliation/bundles`,{method:'POST',headers:authHeaders(vendorApi.bearerToken),body:s5Form});
    expect(s5Legacy.status,await s5Legacy.clone().text()).toBe(201);const s5BundleId=(await s5Legacy.json()).bundles[0].id;
    await page.goto('/#vendor/bundles');
    await page.getByRole('button',{name:'Làm mới danh sách hồ sơ',exact:true}).click();
    await expect(page.getByTestId(`vendor-bundle-${s5BundleId}`)).toContainText('Đang xác minh thông tin');

    // Vendor v1 -> v2 resubmission on S1
    await page.getByTestId(`vendor-bundle-${s1BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#vendor/bundles/${s1BundleId}`), { timeout: 10_000 });
    await page.getByTestId('vendor-resubmit-btn').click();
    await page.waitForURL(url => url.hash.includes('#vendor/upload'), { timeout: 10_000 });
    const s1V2BundleId = await uploadViaVendorUi([
      { name: 'INV-2026-0001.xml', mimeType: 'application/xml', buffer: s1Xml },
    ]);
    await expect(page.getByTestId(`vendor-bundle-${s1V2BundleId}`)).toContainText('v2');

    // Accountant uploads S2 (price/qty mismatch against seeded PO-2026-002 & GRN-2026-002)
    // and S6 (.zip semantic bundle against seeded PO-2026-006 & GRN-2026-006)
    const posRes = await accountantApi.ctx.get(`${API_BASE}/reconciliation/purchase-orders`, {
      headers: authHeaders(accountantApi.bearerToken),
    });
    expect(posRes.status()).toBe(200);
    const posList = ((await posRes.json()) as { purchaseOrders: Array<{ id: string; poNumber: string }> }).purchaseOrders;

    const grnsRes = await accountantApi.ctx.get(`${API_BASE}/reconciliation/grns`, {
      headers: authHeaders(accountantApi.bearerToken),
    });
    expect(grnsRes.status()).toBe(200);
    const grnsList = ((await grnsRes.json()) as { grns: Array<{ id: string; grnNumber: string }> }).grns;

    const po2 = posList.find(p => p.poNumber === 'PO-2026-002')!;
    const grn2 = grnsList.find(g => g.grnNumber === 'GRN-2026-002')!;
    const po6 = posList.find(p => p.poNumber === 'PO-2026-006')!;
    const grn6 = grnsList.find(g => g.grnNumber === 'GRN-2026-006')!;
    expect(po2).toBeTruthy();
    expect(grn2).toBeTruthy();
    expect(po6).toBeTruthy();
    expect(grn6).toBeTruthy();

    const uploadMultipartFetch = async (
      bearer: string,
      parts: Array<{ name: string; mimeType: string; buffer: Buffer }>,
      extraFields: Record<string, string> = {},
    ) => {
      const fd = new FormData();
      fd.append('autoBundle', 'true');
      for (const [k, v] of Object.entries(extraFields)) {
        fd.append(k, v);
      }
      for (const part of parts) {
        fd.append('files', new Blob([new Uint8Array(part.buffer)], { type: part.mimeType }), part.name);
      }
      return fetch(`${API_BASE}/reconciliation/bundles`, {
        method: 'POST',
        headers: authHeaders(bearer),
        body: fd,
      });
    };

    const s2Res = await uploadMultipartFetch(
      accountantApi.bearerToken,
      [
        { name: 'INV-2026-0002.xml', mimeType: 'application/xml', buffer: s2Xml },
        { name: 'INV-2026-0002.pdf', mimeType: 'application/pdf', buffer: s2Pdf },
      ],
      { purchaseOrderId: po2.id, grnId: grn2.id },
    );
    expect(s2Res.status, `S2 upload failed: ${await s2Res.clone().text()}`).toBeLessThan(300);
    const s2Json = (await s2Res.json()) as { bundles: Array<{ id: string; status: string }> };
    const s2BundleId = s2Json.bundles[0].id;
    expect(s2Json.bundles[0].status).toBe('discrepancy');

    const s6Res = await uploadMultipartFetch(
      accountantApi.bearerToken,
      [{ name: 'bundle-S6-semantic.zip', mimeType: 'application/zip', buffer: s6Zip }],
      { purchaseOrderId: po6.id, grnId: grn6.id },
    );
    expect(s6Res.status, `S6 ZIP upload failed: ${await s6Res.clone().text()}`).toBeLessThan(300);
    const s6Json = (await s6Res.json()) as { bundles: Array<{ id: string; status: string }> };
    const s6BundleId = s6Json.bundles[0].id;
    expect(s6Json.bundles[0].status).toBe('proposed_approval');

    // Cross-vendor RBAC check: vendorMain cannot read S2 (owned by vendorNetwork) or propose approval
    expect(
      (await vendorApi.ctx.get(`${API_BASE}/reconciliation/bundles/${s2BundleId}`, { headers: authHeaders(vendorApi.bearerToken) })).status(),
    ).toBe(403);
    expect(
      (
        await vendorApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s1BundleId}/propose-approval`, {
          headers: authHeaders(vendorApi.bearerToken),
          data: {},
        })
      ).status(),
    ).toBe(403);

    // ------------------------------------------------------------------
    // 5. Accountant (Maker): real source preview, explicit OCR review, matching and Field Correction Rate,
    //    clarification thread + vendor reply, and Maker Propose Approval
    // ------------------------------------------------------------------
    await uiLogout(page);
    await uiLogin(page, accountantAcct.email, accountantAcct.password, '#expenses');
    await page.goto('/#accountant/queue');
    await expect(page.getByRole('heading', { level: 1, name: 'Hàng đợi đối chiếu' })).toBeVisible();

    // Check S6 semantic matches visible in Split-Pane Detail
    await page.getByTestId(`queue-bundle-${s6BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#accountant/bundles/${s6BundleId}`), { timeout: 10_000 });
    await expect(page.getByTestId('three-way-match-card').getByRole('row')).toHaveCount(4);
    // Unknown per-field confidence in the visual PDF/PO must be explicitly reviewed.
    let s6Review = (await (await accountantApi.ctx.get(`${API_BASE}/reconciliation/bundles/${s6BundleId}`, { headers: authHeaders(accountantApi.bearerToken) })).json()).bundle;
    expect(s6Review.smartReview.requiredRemaining).toBeGreaterThan(0);
    await expect(page.getByTestId('maker-propose-btn')).toBeDisabled();
    for (let remaining = 0; remaining < 200; remaining++) {
      const field = s6Review.smartReview.fields.find((f: { required: boolean; confirmed: boolean }) => f.required && !f.confirmed);
      if (!field) break;
      expect(field.value !== null || field.fieldKey === '$document').toBe(true);
      const response = await accountantApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s6BundleId}/ocr-review`, {
        headers: authHeaders(accountantApi.bearerToken), data: { documentId: field.documentId, expectedUpdatedAt: s6Review.updatedAt, expectedPolicyRevision: s6Review.smartReview.policy.revision, operationId: crypto.randomUUID(), group: false, items: [{ fieldKey: field.fieldKey, action: 'confirm' }] },
      });
      expect(response.status(), await response.text()).toBe(200); s6Review = (await response.json()).bundle;
    }
    expect(s6Review.smartReview.requiredRemaining).toBe(0); expect(s6Review.correctionRate).toBe(0); expect(s6Review.proposedBy).toBeNull();
    await page.getByTestId('detail-back-btn').click();
    await page.getByTestId(`queue-bundle-${s6BundleId}`).click();
    await expect(page.getByTestId('maker-propose-btn')).toBeEnabled();
    const proposalResponse = page.waitForResponse(res => res.url().endsWith(`/bundles/${s6BundleId}/propose-approval`));
    await page.getByTestId('maker-propose-btn').click();
    expect((await proposalResponse).status()).toBe(200);
    await expect(page.getByTestId('maker-propose-btn')).toBeDisabled();

    // S4 uses actual scan content. OCR review must remain available without invented geometry.
    await page.getByTestId('detail-back-btn').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hàng đợi đối chiếu' })).toBeVisible();
    await page.getByTestId(`queue-bundle-${s4BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#accountant/bundles/${s4BundleId}`), { timeout: 10_000 });
    await page.getByRole('tab', { name: /INV-2026-0004-scan\.png/ }).click();
    const bboxViewer = page.getByTestId('ocr-bbox-viewer');
    await expect(bboxViewer).toBeVisible();
    await expect(bboxViewer.getByRole('img')).toBeVisible();
    await expect(bboxViewer.getByRole('link', { name: 'Mở tệp gốc' })).toBeVisible();
    await page.getByTestId('inspector-tab-ocr').click();
    await page.getByRole('button', {name: /^Tất cả ·/}).click();
    await expect(page.locator('#ocr-invoiceNumber')).toBeVisible();
    await page.locator('#ocr-invoiceNumber').fill('INV-2026-0004-REV');
    await page.locator('[data-field="invoiceNumber"]').getByRole('button', {name: 'Lưu và xác nhận'}).click();
    await expect(page.getByTestId('field-correction-rate-badge')).not.toContainText('Tỷ lệ sửa OCR: 0%');
    await expect(page.getByTestId('maker-propose-btn')).toBeDisabled();

    // Send clarification thread on S4 (switch to "Giải trình & AI" tab)
    await page.getByTestId('inspector-tab-clarify').click();
    await page.getByPlaceholder('Tiêu đề yêu cầu làm rõ').fill('Yêu cầu làm rõ hóa đơn scan INV-2026-0004-REV');
    await page.getByPlaceholder('Nội dung chi tiết gửi Nhà cung cấp…').fill('Vui lòng xác nhận số hóa đơn và tổng tiền sau hiệu chỉnh OCR.');
    await page.getByRole('button', { name: 'Gửi yêu cầu làm rõ' }).click();
    await expect(page.locator('strong', { hasText: 'Yêu cầu làm rõ hóa đơn scan INV-2026-0004-REV' })).toBeVisible();

    // Out-of-tolerance S2 must remain blocked in both UI and API.
    await page.getByTestId('detail-back-btn').click();
    await page.getByTestId(`queue-bundle-${s2BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#accountant/bundles/${s2BundleId}`), { timeout: 10_000 });
    await expect(page.getByTestId('three-way-match-card')).toContainText('Vượt dung sai');
    await expect(page.getByTestId('maker-propose-btn')).toBeDisabled();
    expect((await accountantApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s2BundleId}/propose-approval`, {
      headers: authHeaders(accountantApi.bearerToken), data: {},
    })).status()).toBe(409);

    // Verify Accountant cannot decide as Checker via API (403)
    expect(
      (
        await accountantApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s4BundleId}/decision`, {
          headers: authHeaders(accountantApi.bearerToken),
          data: { decision: 'approve', reason: '' },
        })
      ).status(),
    ).toBe(403);

    // Vendor replies to clarification thread in #vendor/bundles/:id
    await uiLogout(page);
    await uiLogin(page, vendorAcct.email, vendorAcct.password, '#vendor');
    await page.goto('/#vendor/bundles');
    await page.getByTestId(`vendor-bundle-${s4BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#vendor/bundles/${s4BundleId}`), { timeout: 10_000 });
    await page.getByTestId('vendor-detail-tab-clarifications').click();
    await page.getByLabel('Phản hồi kèm bằng chứng',{exact:true}).fill('Đã kiểm tra và xác nhận đúng số hóa đơn scan.');
    await page.getByRole('button', { name: 'Gửi phản hồi kèm bằng chứng',exact:true }).click();
    await expect(page.locator('text=Đã kiểm tra và xác nhận đúng số hóa đơn scan.')).toBeVisible();

    // ------------------------------------------------------------------
    // 6. Admin (Full Authority) unified workflow: create transaction via #admin/upload,
    //    edit OCR directly + decide on an upload without a proposal, Override/Reject, role switch Accountant<->Admin,
    //    SHA-256 Audit Chain verify & CSV/JSON export, Metrics & WCAG AA across 3 viewports
    // ------------------------------------------------------------------
    await uiLogout(page);
    await uiLogin(page, adminAcct.email, adminAcct.password, '#expenses');
    await page.goto('/#admin/metrics');
    await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' })).toBeVisible();
    await switchAdminSpace(page, 'approval');
    await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ giao dịch' })).toBeVisible();

    // Admin creates a fresh transaction directly via #admin/upload (distinct invoiceNumber to avoid DUPLICATE_INVOICE)
    await page.getByTestId('nav-tab-admin-upload').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tạo giao dịch mới' })).toBeVisible();
    const adminFreshXml = Buffer.from(
      s1Xml.toString('utf8').replaceAll('INV-2026-0001', 'INV-2026-ADM1').replaceAll('<SHDon>1</SHDon>', '<SHDon>9001</SHDon>').replaceAll('<SHDon>0001</SHDon>', '<SHDon>9001</SHDon>'),
      'utf8',
    );
    await page.getByRole('radio',{name:'Thiết lập thủ công',exact:true}).check();
    await page.getByRole('combobox',{name:'Nhà cung cấp',exact:true}).click();
    await page.getByRole('option',{name:/Thông Xanh/}).click();
    await page.getByRole('combobox',{name:'Đơn đặt hàng',exact:true}).click();
    await page.getByRole('option',{name:'PO-2026-001',exact:true}).click();
    await page.getByRole('combobox',{name:'Phiếu nhập kho',exact:true}).click();
    await page.getByRole('option',{name:'GRN-2026-001',exact:true}).click();
    await page.getByTestId('internal-upload-files').setInputFiles([{name:'INV-2026-ADM1.xml',mimeType:'application/xml',buffer:adminFreshXml}]);
    await expect(page.getByRole('checkbox',{name:'Chọn Bộ chứng từ',exact:true})).toBeEnabled();
    await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();
    await page.getByRole('checkbox',{name:'Chọn Bộ chứng từ',exact:true}).check();
    await page.getByTestId('internal-upload-submit').click();
    await page.getByRole('dialog').getByRole('button',{name:'Xác nhận nộp',exact:true}).click();
    await expect(page.getByRole('button',{name:'Mở hồ sơ đã tiếp nhận',exact:true})).toBeVisible({timeout:30000});
    await page.getByRole('button',{name:'Mở hồ sơ đã tiếp nhận',exact:true}).click();
    await page.waitForURL(url=>url.hash.startsWith('#admin/bundles/'));
    const adminCreatedId=page.url().split('/').at(-1)!;
    await expect(page.getByTestId('admin-inspector-tab-ocr')).toBeVisible();
    await expect(page.getByTestId('admin-inspector-tab-clarify')).toBeVisible();
    await page.getByTestId('admin-inspector-tab-ocr').click();
    await page.getByRole('button', {name: /^Tất cả ·/}).click();
    await page.locator('#ocr-invoiceNumber').fill('INV-2026-ADM1-OK');
    await page.locator('[data-field="invoiceNumber"]').getByRole('button', {name: 'Lưu và xác nhận'}).click();
    await expect(page.getByTestId('field-correction-rate-badge')).not.toContainText('Tỷ lệ sửa OCR: 0%');
    await expect(page.getByTestId('checker-approve-btn')).toBeEnabled();
    await page.getByTestId('checker-approve-btn').click();
    await page.getByTestId('confirm-decision-btn').click();
    await expect(page.locator('main')).toContainText('Đã phê duyệt');
    await page.getByTestId('admin-inspector-tab-decision').click();
    await expect(page.locator('main')).not.toContainText('Người trình đã tự phê duyệt');

    // Admin promotes Accountant -> Admin and switches back via #admin/users
    await switchAdminSpace(page, 'management');
    await page.getByTestId('nav-tab-admin-users').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Thành viên và quyền truy cập' })).toBeVisible();
    const promoteBtn = page.getByRole('button', { name: 'Nâng lên Admin' }).first();
    await expect(promoteBtn).toBeVisible();
    await promoteBtn.click();
    const demoteBtn = page.getByRole('button', { name: 'Chuyển về Kế toán' }).first();
    await expect(demoteBtn).toBeVisible();
    await demoteBtn.click();
    await expect(page.getByRole('button', { name: 'Nâng lên Admin' }).first()).toBeVisible();

    // Return to approvals list
    await switchAdminSpace(page, 'approval');
    await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ giao dịch' })).toBeVisible();

    // Vendor reply does not resolve the clarification or remaining OCR review on S4.
    await page.getByTestId(`admin-bundle-${s4BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#admin/bundles/${s4BundleId}`), { timeout: 10_000 });
    await expect(page.getByTestId('checker-approve-btn')).toBeDisabled();
    await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
    expect((await adminApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s4BundleId}/decision`, {
      headers: authHeaders(adminApi.bearerToken), data: { decision: 'approve', reason: '' },
    })).status()).toBe(409);

    // S2 cannot bypass unresolved evidence through an override, even with a reason.
    await page.getByTestId('detail-back-btn').click();
    await page.getByTestId(`admin-bundle-${s2BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#admin/bundles/${s2BundleId}`), { timeout: 10_000 });
    await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
    expect((await adminApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s2BundleId}/decision`, {
      headers: authHeaders(adminApi.bearerToken),
      data: { decision: 'override', reason: 'Chấp nhận chênh lệch giá theo phụ lục hợp đồng đã ký' },
    })).status()).toBe(409);

    // S6 has verified matching evidence and an explicit Accountant proposal.
    await page.getByTestId('detail-back-btn').click();
    await page.getByTestId(`admin-bundle-${s6BundleId}`).click();
    await page.getByTestId('checker-approve-btn').click();
    await page.getByTestId('confirm-decision-btn').click();
    await expect(page.getByTestId('checker-approve-btn')).toBeDisabled();
    await expect(page.locator('main')).toContainText('Đã phê duyệt');

    // The vendor's XML-only v2 does not supply structured PO/GRN links.
    expect((await adminApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s1V2BundleId}/propose-approval`, {
      headers: authHeaders(adminApi.bearerToken), data: {},
    })).status()).toBe(409);

    // Admin can propose and self-approve a clean, explicitly linked upload.
    const selfUpload = await uploadMultipartFetch(adminApi.bearerToken, [{
      name: 'INV-2026-SELF1.xml', mimeType: 'application/xml',
      buffer: Buffer.from(adminFreshXml.toString('utf8').replaceAll('INV-2026-ADM1', 'INV-2026-SELF1')),
    }], {
      purchaseOrderId: posList.find(p => p.poNumber === 'PO-2026-001')!.id,
      grnId: grnsList.find(g => g.grnNumber === 'GRN-2026-001')!.id,
    });
    expect(selfUpload.status, `Self-approval fixture upload: ${await selfUpload.clone().text()}`).toBe(201);
    const selfBundleId = ((await selfUpload.json()) as { bundles: Array<{ id: string }> }).bundles[0].id;
    await page.getByTestId('detail-back-btn').click();
    await page.reload();
    await page.getByTestId(`admin-bundle-${selfBundleId}`).click();
    await page.getByRole('button', { name: 'Trả về kế toán', exact: true }).click();
    await page.locator('#contextual-reason').fill('Bổ sung căn cứ nội bộ trước khi quyết định');
    await page.getByRole('dialog').getByRole('button', { name: 'Trả về kế toán', exact: true }).click();
    await expect(page.getByTestId('contextual-panel')).toContainText('Bổ sung căn cứ nội bộ');
    await expect(page.getByTestId('checker-approve-btn')).toBeDisabled();
    await page.getByRole('button', { name: 'Hoàn tất bổ sung', exact: true }).click();
    await page.locator('#contextual-reason').fill('Đã kiểm tra lại chứng từ gốc đầy đủ');
    await page.getByRole('dialog').getByRole('button', { name: 'Hoàn tất bổ sung nội bộ', exact: true }).click();
    await expect(page.getByTestId('admin-propose-btn')).toBeEnabled();
    await page.getByTestId('admin-propose-btn').click();
    await expect(page.getByTestId('admin-propose-btn')).toHaveCount(0);
    await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
    await page.getByTestId('checker-approve-btn').click();
    await page.getByTestId('confirm-decision-btn').click();
    await expect(page.locator('main')).toContainText('Đã phê duyệt');

    // Revocation preserves v1 and opens a distinct revision requiring re-evaluation.
    await page.getByRole('button', { name: 'Thu hồi và tạo phiên bản điều chỉnh', exact:true }).click();
    await page.locator('#contextual-reason').fill('Điều chỉnh quyết định trên phiên bản mới có kiểm soát');
    await page.getByRole('button', {name:'Xác nhận thu hồi',exact:true}).click();
    await expect(page.getByRole('button',{name:'Đánh giá lại hồ sơ',exact:true})).toBeVisible();
    const preserved = (await (await adminApi.ctx.get(`${API_BASE}/reconciliation/bundles/${selfBundleId}`,{headers:authHeaders(adminApi.bearerToken)})).json()).bundle;
    expect(preserved.status).toBe('approved'); expect(preserved.replacementId).toBeTruthy();
    await expect(page).toHaveURL(new RegExp(preserved.replacementId));

    // Checker Reject with mandatory reason on S3
    await page.getByTestId('detail-back-btn').click();
    await page.getByTestId(`admin-bundle-${s3BundleId}`).click();
    await page.waitForURL(url => url.hash.includes(`#admin/bundles/${s3BundleId}`), { timeout: 10_000 });
    await page.getByTestId('checker-reject-btn').click();
    await page.locator('#checker-reason-input').fill('Từ chối do phát hiện chỉnh sửa tổng tiền PDF khác XML gốc');
    await page.getByTestId('confirm-decision-btn').click();
    await expect(page.locator('main')).toContainText('Đã từ chối');

    // P05 verifies each S5 signal, then requires a separate re-evaluation.
    let riskDetail = (await (await adminApi.ctx.get(`${API_BASE}/reconciliation/bundles/${s5BundleId}`, {headers:authHeaders(adminApi.bearerToken)})).json()).bundle;
    const originalFindings = JSON.stringify(riskDetail.matchResult.fraudFindings);
    for (const finding of riskDetail.matchResult.fraudFindings) {
      const verified = await adminApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s5BundleId}/contextual-actions`, {headers:authHeaders(adminApi.bearerToken),data:{
        operationId: crypto.randomUUID(), action:'conclude_risk', expectedUpdatedAt:riskDetail.updatedAt, expectedPolicyRevision:riskDetail.smartReview.policy.revision,
        reason:'Đã đối chiếu chứng từ và xác minh thông tin trên fixture cô lập', findingKey:JSON.stringify(finding), conclusion:'cleared', documentIds:[riskDetail.documents[0].id],
      }});
      expect(verified.status()).toBe(200); riskDetail=(await verified.json()).bundle;
    }
    expect(riskDetail.eligibility.blockers.some((b: {code:string})=>b.code==='reevaluation')).toBe(true);
    const reassessed = await adminApi.ctx.post(`${API_BASE}/reconciliation/bundles/${s5BundleId}/ocr-review`, {headers:authHeaders(adminApi.bearerToken),data:{
      operationId:crypto.randomUUID(),documentId:riskDetail.documents[0].id,expectedUpdatedAt:riskDetail.updatedAt,expectedPolicyRevision:riskDetail.smartReview.policy.revision,recheck:true,group:false,items:[],
    }});
    expect(reassessed.status()).toBe(200); riskDetail=(await reassessed.json()).bundle;
    expect(JSON.stringify(riskDetail.matchResult.fraudFindings)).toBe(originalFindings);
    expect(riskDetail.decidedBy).toBeNull();
    expect(riskDetail.eligibility.blockers.some((b: {code:string})=>b.code==='risk')).toBe(false);

    // Sidebar -> Audit Trail page -> Verify Chain Integrity & CSV/JSON export
    await switchAdminSpace(page, 'management');
    await page.getByTestId('nav-tab-admin-audit').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nhật ký kiểm toán' })).toBeVisible();
    await page.getByTestId('verify-chain-btn').click();
    await expect(page.getByTestId('chain-verify-result')).toBeVisible();
    await expect(page.getByTestId('chain-verify-result')).toContainText('CHUỖI TOÀN VẸN HỢP LỆ');

    const csvRes = await adminApi.ctx.get(`${API_BASE}/reconciliation/audit-events/export?format=csv`, {
      headers: authHeaders(adminApi.bearerToken),
    });
    expect(csvRes.status()).toBe(200);
    expect(await csvRes.text()).toContain('eventHash');

    const jsonRes = await adminApi.ctx.get(`${API_BASE}/reconciliation/audit-events/export?format=json`, {
      headers: authHeaders(adminApi.bearerToken),
    });
    expect(jsonRes.status()).toBe(200);
    const jsonExport = (await jsonRes.json()) as { events: unknown[] };
    expect(jsonExport.events.length).toBeGreaterThan(0);

    // Sidebar -> Metrics & Pipeline Logs page
    await page.getByTestId('nav-tab-admin-metrics').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' })).toBeVisible();
    await expect(page.locator('text=Structured Pipeline Logs')).toBeVisible();

    // Authenticated WCAG AA + Overflow + Visual QA across 1440x900, 1280x800, 390x844
    fs.mkdirSync(VISUAL_QA_DIR, { recursive: true });
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto('/#admin/approvals');
      await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ giao dịch' })).toBeVisible();
      await assertNoHorizontalOverflow(page, `#admin/approvals @ ${vp.name}`);
      await page.screenshot({ path: path.join(VISUAL_QA_DIR, `auth-admin-${vp.name}.png`) });
      await runAxeWcagAA(page, `#admin/approvals @ ${vp.name}`);

      await page.goto('/#admin/upload');
      await expect(page.getByRole('heading', { level: 1, name: 'Tạo giao dịch mới' })).toBeVisible();
      await assertNoHorizontalOverflow(page, `#admin/upload @ ${vp.name}`);
      if (vp.name === 'desktop-1440') {
        await page.screenshot({ path: path.join(VISUAL_QA_DIR, `auth-admin-upload-${vp.name}.png`) });
      }
      await runAxeWcagAA(page, `#admin/upload @ ${vp.name}`);

      await page.goto(`/#admin/bundles/${s4BundleId}`);
      await expect(page.getByTestId('checker-approve-btn')).toBeVisible();
      await assertNoHorizontalOverflow(page, `#admin/bundles/:id @ ${vp.name}`);
      if (vp.name === 'desktop-1440') {
        await page.screenshot({ path: path.join(VISUAL_QA_DIR, `auth-admin-detail-${vp.name}.png`) });
      }
      await runAxeWcagAA(page, `#admin/bundles/:id @ ${vp.name}`);

      await page.goto('/#accountant/queue');
      await expect(page.getByRole('heading', { level: 1, name: 'Hàng đợi đối chiếu' })).toBeVisible();
      await assertNoHorizontalOverflow(page, `#accountant/queue @ ${vp.name}`);
      await page.screenshot({ path: path.join(VISUAL_QA_DIR, `auth-accountant-${vp.name}.png`) });
      await runAxeWcagAA(page, `#accountant/queue @ ${vp.name}`);

      await page.goto(`/#accountant/bundles/${s4BundleId}`);
      await expect(page.getByTestId('maker-propose-btn')).toBeVisible();
      await assertNoHorizontalOverflow(page, `#accountant/bundles/:id @ ${vp.name}`);
      if (vp.name === 'desktop-1440') {
        await page.screenshot({ path: path.join(VISUAL_QA_DIR, `auth-accountant-detail-${vp.name}.png`) });
      }
      await runAxeWcagAA(page, `#accountant/bundles/:id @ ${vp.name}`);
    }

    await uiLogout(page);
    await uiLogin(page, vendorAcct.email, vendorAcct.password, '#vendor');
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/#vendor/bundles');
      await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ đã nộp' })).toBeVisible();
      await assertNoHorizontalOverflow(page, `#vendor/bundles @ ${vp.name}`);
      await page.screenshot({ path: path.join(VISUAL_QA_DIR, `auth-vendor-${vp.name}.png`) });
      await runAxeWcagAA(page, `#vendor/bundles @ ${vp.name}`);
    }

    await vendorApi.ctx.dispose();
    await accountantApi.ctx.dispose();
    await adminApi.ctx.dispose();

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });
  test('exception submission requires separate Admin evidence verification and preserves accountant/Admin authority', async ({ page, playwright }) => {
    test.setTimeout(150000);
    // Live cases share one loopback IP. Respect the real authentication window without disabling its protection.
    await test.step('Allow the previous live case authentication window to expire', () => new Promise<void>(resolve => setTimeout(resolve, 61000)));
    const anon = await playwright.request.newContext();
    const session = await (await anon.get(`${API_BASE}/auth/session`)).json();
    const created = await anon.post(`${API_BASE}/showcase/evaluation-org`, { headers: { origin: WEB_ORIGIN, 'x-xsrf-token': session.csrfToken }, data: {} });
    expect(created.status()).toBe(201);
    const org = await created.json(), admin = org.accounts.find((a: RoleAccount) => a.role === 'admin'), accountant = org.accounts.find((a: RoleAccount) => a.role === 'accountant');
    const a = await apiLogin(playwright.request, admin.email, admin.password), c = await apiLogin(playwright.request, accountant.email, accountant.password);
    const headers = { authorization: `Bearer ${a.bearerToken}` }, accHeaders = { authorization: `Bearer ${c.bearerToken}` };
    const accountantContext = await page.context().browser()!.newContext({ storageState: await c.ctx.storageState() });
    const accountantPage = await accountantContext.newPage();
    try {
      const policy = await a.ctx.put(`${API_BASE}/reconciliation/tolerance-policies`, { headers, data: { name: 'Chính sách kiểm thử ngoại lệ', priceTolerancePct: 2, qtyTolerancePct: 0, amountToleranceVnd: 50000, autoApproveMaxVnd: 0, isDefault: true, ocrRequiredThreshold: 85, exceptionCodes: ['UNIT_PRICE_MISMATCH', 'TOTAL_AMOUNT_MISMATCH'] } });
      expect(policy.status()).toBe(200);
      const pos = (await (await a.ctx.get(`${API_BASE}/reconciliation/purchase-orders`, { headers })).json()).purchaseOrders;
      const grns = (await (await a.ctx.get(`${API_BASE}/reconciliation/grns`, { headers })).json()).grns;
      const xml = (await (await anon.get(`${API_BASE}/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml`)).text()).replaceAll('450000', '500000').replaceAll('4950000', '5500000').replaceAll('INV-2026-0001', 'INV-EXCEPTION');
      const uploaded = await a.ctx.post(`${API_BASE}/reconciliation/bundles`, { headers, multipart: { purchaseOrderId: pos.find((p: {poNumber: string}) => p.poNumber === 'PO-2026-001').id, grnId: grns.find((g: {grnNumber: string}) => g.grnNumber === 'GRN-2026-001').id, files: { name: 'INV-EXCEPTION.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) } } });
      expect(uploaded.status(), await uploaded.text()).toBe(201);
      const id = (await uploaded.json()).bundle.id;
      let bundle = (await (await a.ctx.get(`${API_BASE}/reconciliation/bundles/${id}`, { headers })).json()).bundle;
      for (let index = 0; index < 60; index++) {
        const field = bundle.smartReview.fields.find((f: {required:boolean;confirmed:boolean}) => f.required && !f.confirmed);
        if (!field) break;
        const response = await c.ctx.post(`${API_BASE}/reconciliation/bundles/${id}/ocr-review`, { headers: accHeaders, data: { documentId: field.documentId, expectedUpdatedAt: bundle.updatedAt, expectedPolicyRevision: bundle.smartReview.policy.revision, operationId: crypto.randomUUID(), group: false, items: [{ fieldKey: field.fieldKey, action: 'confirm' }] } });
        expect(response.status(), await response.text()).toBe(200); bundle = (await response.json()).bundle;
      }
      expect(bundle.eligibility.exceptionCandidate).toBe(true); expect(bundle.eligibility.exceptionAllowed).toBe(false);
      expect((await c.ctx.post(`${API_BASE}/reconciliation/bundles/${id}/propose-approval`, { headers: accHeaders, data: { kind: 'normal' } })).status()).toBe(409);
      expect((await c.ctx.post(`${API_BASE}/reconciliation/bundles/${id}/exception-evidence`, { headers: accHeaders, data: { expectedUpdatedAt: bundle.updatedAt, expectedPolicyRevision: bundle.smartReview.policy.revision, reason: 'Căn cứ điều chỉnh giá', documentIds: [bundle.documents[0].id], messageIds: [] } })).status()).toBe(403);
      await uiLogin(page, admin.email, admin.password, '#expenses'); await page.goto(`/#admin/bundles/${id}`);
      await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
      await page.getByLabel('Lý do chấp nhận sai lệch').fill('Chấp nhận theo căn cứ điều chỉnh giá đã kiểm tra');
      await page.getByRole('checkbox', { name: 'INV-EXCEPTION.xml', exact: true }).check();
      const verified = page.waitForResponse(r => r.url().endsWith('/exception-evidence'));
      await page.getByRole('button', { name: 'Xác minh căn cứ', exact: true }).click(); expect((await verified).status()).toBe(200);
      await expect(page.getByText('Căn cứ ngoại lệ đã xác minh', { exact: true })).toBeVisible();
      await expect(page.getByTestId('checker-approve-btn')).toBeDisabled();
      await accountantPage.goto(`${WEB_ORIGIN}/#accountant/bundles/${id}`);
      await expect(accountantPage.getByTestId('maker-propose-btn')).toHaveText('Trình ngoại lệ'); const proposed = accountantPage.waitForResponse(r => r.url().endsWith('/propose-approval')); await accountantPage.getByTestId('maker-propose-btn').click(); expect((await proposed).status()).toBe(200); await expect(accountantPage.getByTestId('maker-propose-btn')).toBeDisabled();
      await page.reload();
      await expect(page.getByTestId('checker-approve-btn')).toBeDisabled(); await page.getByTestId('checker-override-btn').click(); await page.getByLabel('Lý do quyết định').fill('Duyệt ngoại lệ với căn cứ đã xác minh');
      const decided = page.waitForResponse(r => r.url().endsWith('/decision')); await page.getByTestId('confirm-decision-btn').click(); expect((await decided).status()).toBe(200); await expect(page.getByTestId('checker-override-btn')).toBeDisabled();
      const final = (await (await a.ctx.get(`${API_BASE}/reconciliation/bundles/${id}`, { headers })).json()).bundle; expect(final.status).toBe('overridden');
      const events = (await (await a.ctx.get(`${API_BASE}/reconciliation/audit-events`, { headers })).json()).events.filter((event: {bundleId:string}) => event.bundleId === id);
      for (const action of ['EXCEPTION_EVIDENCE_VERIFIED', 'APPROVAL_PROPOSED', 'CHECKER_DECISION']) expect(events.filter((event: {action:string}) => event.action === action)).toHaveLength(1);
    } finally { await accountantContext.close(); await anon.dispose(); await a.ctx.dispose(); await c.ctx.dispose(); }
  });

  test('Smart Upload keeps unselected drafts, recovers a lost confirmation response and separates shared evidence from source', async ({page,playwright},testInfo)=>{
    test.skip(testInfo.project.name!=='chromium-desktop');test.setTimeout(120000);
    const anon=await playwright.request.newContext();const session=await(await anon.get(`${API_BASE}/auth/session`)).json();
    const created=await anon.post(`${API_BASE}/showcase/evaluation-org`,{headers:{origin:WEB_ORIGIN,'x-xsrf-token':session.csrfToken},data:{}});expect(created.status()).toBe(201);
    const org=await created.json(),vendor=org.accounts.find((a:RoleAccount)=>a.role==='vendor'),admin=org.accounts.find((a:RoleAccount)=>a.role==='admin');
    const va=await apiLogin(playwright.request,vendor.email,vendor.password),aa=await apiLogin(playwright.request,admin.email,admin.password);
    const headers={authorization:`Bearer ${aa.bearerToken}`},vendorHeaders={authorization:`Bearer ${va.bearerToken}`};
    try{
      const xml=await(await anon.get(`${API_BASE}/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml`)).text();
      const pdf=await(await anon.get(`${API_BASE}/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.pdf`)).body();
      await uiLogin(page,vendor.email,vendor.password,'#vendor');await page.goto('/#vendor/upload');
      const response=page.waitForResponse(r=>/upload-drafts\/[^/]+\/files$/.test(r.url())&&r.request().method()==='POST');
      await page.getByTestId('vendor-upload-files').setInputFiles([
        {name:'P06-A.xml',mimeType:'application/xml',buffer:Buffer.from(xml.replace(/<SHDon>[^<]*<\/SHDon>/,'<SHDon>P06-A</SHDon>'))},
        {name:'P06-B.xml',mimeType:'application/xml',buffer:Buffer.from(xml.replace(/<SHDon>[^<]*<\/SHDon>/,'<SHDon>P06-B</SHDon>'))},
        {name:'DN-unassigned.pdf',mimeType:'application/pdf',buffer:pdf},
        {name:'invalid.exe',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')},
      ]);
      const draft=(await(await response).json()).draft;expect(draft.groups).toHaveLength(2);expect(draft.unassignedFileIds).toHaveLength(1);
      await expect(page.getByRole('alert')).toContainText('invalid.exe');await expect(page.getByText('Cần phân loại · 1 tệp',{exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();await page.getByRole('checkbox',{name:'Chọn P06-A',exact:true}).check();
      let intercepted=false;await page.route(`**/upload-drafts/${draft.id}/confirm`,async route=>{if(intercepted)return route.continue();intercepted=true;await route.fetch();await route.abort();});
      await page.getByTestId('vendor-upload-submit').click();await page.getByRole('dialog').getByRole('button',{name:'Xác nhận nộp',exact:true}).click();
      await expect(page.getByRole('button',{name:'Đọc lại trạng thái nháp',exact:true})).toBeVisible();
      await page.getByRole('dialog').getByRole('button',{name:'Quay lại kiểm tra',exact:true}).click();
      await page.getByRole('button',{name:'Đọc lại trạng thái nháp',exact:true}).click();
      await expect(page.getByRole('button',{name:'Mở hồ sơ đã tiếp nhận',exact:true})).toBeVisible({timeout:30000});
      const accepted=(await(await va.ctx.get(`${API_BASE}/reconciliation/upload-drafts/${draft.id}`,{headers:vendorHeaders})).json()).draft;
      expect(accepted.jobs).toHaveLength(1);const id=accepted.jobs[0].bundleId;
      const unchangedGroups=accepted.groups.map(({errors: _errors,job: _job,...g}:Record<string,unknown>)=>g);
      const unchangedResponse=await va.ctx.patch(`${API_BASE}/reconciliation/upload-drafts/${draft.id}`,{headers:vendorHeaders,data:{expectedRevision:accepted.revision,groups:unchangedGroups}});
      expect(unchangedResponse.status(),await unchangedResponse.text()).toBe(200);
      const unchanged=(await unchangedResponse.json()).draft;
      for(const key of ['revision','updatedAt','expiresAt','previewExpiresAt'])expect(unchanged[key]).toEqual(accepted[key]);
      await page.reload();await page.getByRole('button',{name:'Tiếp tục xử lý',exact:true}).click();
      await expect(page.getByRole('checkbox',{name:'Chọn P06-B',exact:true})).toBeVisible();
      const savedPending=page.waitForResponse(r=>r.url().endsWith(`/upload-drafts/${draft.id}`)&&r.request().method()==='PATCH');
      await page.getByRole('textbox',{name:'Tên nhóm',exact:true}).fill('P06-B reviewed');
      await page.getByRole('textbox',{name:'Tên nhóm',exact:true}).press('Tab');
      const editedResponse=await savedPending;expect(editedResponse.status(),await editedResponse.text()).toBe(200);
      const edited=(await editedResponse.json()).draft;
      expect(edited.revision).toBe(accepted.revision+1);expect(edited.previewExpiresAt).toBeNull();expect(edited.jobs).toEqual(accepted.jobs);
      await page.reload();await page.getByRole('button',{name:'Tiếp tục xử lý',exact:true}).click();
      await expect(page.getByRole('checkbox',{name:'Chọn P06-B reviewed',exact:true})).toBeVisible();
      await expect(page.getByText('Cần phân loại · 1 tệp',{exact:true})).toBeVisible();
      for(const width of [1366,768,390,360]){await page.setViewportSize({width,height:900});await assertNoHorizontalOverflow(page,`P06 resumed draft ${width}`);await runAxeWcagAA(page,`P06 resumed draft ${width}`);}
      const listed=(await(await va.ctx.get(`${API_BASE}/reconciliation/bundles`,{headers:vendorHeaders})).json()).bundles;
      expect(listed.filter((b:{invoiceNumber:string})=>b.invoiceNumber==='P06-A')).toHaveLength(1);expect(listed.some((b:{invoiceNumber:string})=>b.invoiceNumber==='P06-B')).toBe(false);
      const threadResponse=await aa.ctx.post(`${API_BASE}/reconciliation/bundles/${id}/clarifications`,{headers,data:{subject:'Cần bằng chứng giao nhận',body:'Vui lòng bổ sung biên bản giao nhận',isAiDraft:false}});expect(threadResponse.status(),await threadResponse.text()).toBe(201);
      const before=(await(await va.ctx.get(`${API_BASE}/reconciliation/bundles/${id}`,{headers:vendorHeaders})).json()).bundle;
      await page.goto(`/#vendor/bundles/${id}`);await page.getByTestId('vendor-detail-tab-clarifications').click();
      await page.getByLabel('Phản hồi kèm bằng chứng',{exact:true}).fill('Đã bổ sung bằng chứng, đề nghị doanh nghiệp kiểm tra.');
      const attached=page.waitForResponse(r=>r.url().endsWith('/attachments')&&r.request().method()==='POST');
      await page.getByLabel('Đính kèm bằng chứng',{exact:true}).setInputFiles({name:'bien-ban.pdf',mimeType:'application/pdf',buffer:pdf});expect((await attached).status()).toBe(201);
      await page.getByRole('button',{name:'Gửi phản hồi kèm bằng chứng',exact:true}).click();
      await expect(page.getByRole('link',{name:/bien-ban.pdf/})).toBeVisible();
      const after=(await(await va.ctx.get(`${API_BASE}/reconciliation/bundles/${id}`,{headers:vendorHeaders})).json()).bundle;
      expect(after.documents).toEqual(before.documents);expect(after.version).toBe(before.version);expect(after.matchResult).toEqual(before.matchResult);
      const activity=await va.ctx.get(`${API_BASE}/reconciliation/bundles/${id}/activity`,{headers:vendorHeaders});expect((await activity.json()).waitingOn).toBe('company');
      await runAxeWcagAA(page,'P06 vendor shared evidence');
    }finally{await va.ctx.dispose();await aa.ctx.dispose();await anon.dispose();}
  });

  // Share the serial live suite so identity-heavy cases do not consume the same IP rate budget in parallel.
  registerOnboardingTests();

});
