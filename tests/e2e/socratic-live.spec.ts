import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const SCREENSHOT_DIR =
  process.env.PYNEATH_E2E_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../../.openai/playwright-screenshots');

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '390x844', width: 390, height: 844 },
] as const;

const explicitApiUrl = process.env.PYNEATH_E2E_API_URL?.replace(/\/+$/, '') || '';
const apiProbeBase = explicitApiUrl || 'http://127.0.0.1:4173/api/v1';

async function checkLiveBackendAvailable(request: APIRequestContext): Promise<{ ok: boolean; reason?: string }> {
  try {
    const res = await request.get(`${apiProbeBase}/auth/session`, { timeout: 4_000 });
    if (!res.ok()) {
      return { ok: false, reason: `GET ${apiProbeBase}/auth/session returned ${res.status()}` };
    }
    const json = (await res.json()) as { csrfToken?: unknown };
    if (typeof json?.csrfToken !== 'string') {
      return { ok: false, reason: `Unexpected session payload from ${apiProbeBase}/auth/session` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : `Failed to reach ${apiProbeBase}/auth/session`,
    };
  }
}

async function assertLayoutHealthy(page: Page, label: string) {
  const audit = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    const clipped: string[] = [];
    const overlaps: string[] = [];

    const isInsideHorizontalScroll = (el: Element): boolean => {
      let cur: Element | null = el.parentElement;
      while (cur) {
        const style = getComputedStyle(cur);
        if (
          (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          cur.scrollWidth > cur.clientWidth + 2
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const isVisible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1;
    };

    const targets = Array.from(
      document.querySelectorAll('h1, h2, button, a, input, select, textarea, [data-testid]'),
    );

    for (const el of targets) {
      if (!isVisible(el)) continue;
      if (el.closest('[aria-hidden="true"]') || el.closest('.sr-only')) continue;
      if (isInsideHorizontalScroll(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.left < -3 || rect.right > vw + 3) {
        const id = el.getAttribute('data-testid') || el.tagName.toLowerCase();
        clipped.push(`${id}[${Math.round(rect.left)}..${Math.round(rect.right)} > vw=${vw}]`);
      }
    }

    // Check sibling nav/tablist buttons for unintentional overlap
    const groups = Array.from(document.querySelectorAll('nav, [role="tablist"], [role="toolbar"]'));
    for (const group of groups) {
      if (!isVisible(group)) continue;
      const items = Array.from(group.querySelectorAll('a, button')).filter(isVisible);
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          if (items[i].contains(items[j]) || items[j].contains(items[i])) continue;
          const a = items[i].getBoundingClientRect();
          const b = items[j].getBoundingClientRect();
          const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (ix * iy > 6) {
            overlaps.push(
              `${items[i].textContent?.trim() || 'item'} <-> ${items[j].textContent?.trim() || 'item'}`,
            );
          }
        }
      }
    }

    return { vw, sw, clipped: clipped.slice(0, 8), overlaps: overlaps.slice(0, 8) };
  });

  expect(
    audit.sw,
    `Horizontal overflow at ${label}: scrollWidth=${audit.sw} > clientWidth=${audit.vw}`,
  ).toBeLessThanOrEqual(audit.vw);
  expect(audit.clipped, `Clipped elements at ${label}: ${audit.clipped.join(', ')}`).toEqual([]);
  expect(audit.overlaps, `Overlapping controls at ${label}: ${audit.overlaps.join(', ')}`).toEqual([]);
}

async function assertZeroAxeViolations(page: Page, label: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations,
    `WCAG AA violations on ${label}: ${JSON.stringify(result.violations, null, 2)}`,
  ).toEqual([]);
}

async function captureShot(page: Page, filename: string) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, filename), fullPage: false });
}

test.describe('VIN-02 Socratic Live End-to-End Verification', () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ request }) => {
    const probe = await checkLiveBackendAvailable(request);
    if (!probe.ok) {
      if (explicitApiUrl || process.env.PYNEATH_E2E_LIVE === '1') {
        throw new Error(`Live backend expected but unreachable: ${probe.reason}`);
      }
      test.skip(true, `Live backend not running (${probe.reason}); skipping live E2E.`);
    }
  });

  test('student zero-leak, quick demo presets, KG DAG, custom problem, detour, instructor 4 tabs, benchmarks, WCAG AA & responsive screenshots', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Full live multi-role suite runs on chromium-desktop');

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    const leakedStudentPayloads: string[] = [];

    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', err => pageErrors.push(err.message));
    page.on('response', async res => {
      const status = res.status();
      const url = res.url();
      if (status >= 500) {
        serverErrors.push(`${status} ${url}`);
      }
      // Zero-Leak check on ALL student-facing Socratic JSON payloads
      const isStudentSocraticJson =
        url.includes('/api/v1/socratic/') &&
        !url.includes('/instructor/') &&
        !url.includes('/benchmarks') &&
        !url.includes('/turns/stream');
      if (isStudentSocraticJson && status >= 200 && status < 300) {
        const contentType = res.headers()['content-type'] ?? '';
        if (contentType.includes('application/json')) {
          try {
            const text = await res.text();
            if (text.includes('"canonicalAnswer"') || text.includes('"solutionSteps"')) {
              leakedStudentPayloads.push(url);
            }
          } catch {
            // Ignore response bodies already disposed on navigation
          }
        }
      }
    });

    // =========================================================================
    // (a) One-click Demo Sinh vien -> #studio -> Zero-Leak verification
    // =========================================================================
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#home');
    await expect(page.getByTestId('hero-demo-student')).toBeVisible();
    await page.getByTestId('hero-demo-student').click();

    await expect(page).toHaveURL(/#studio/);
    await expect(page.getByTestId('active-problem-card')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('kg-dag-panel')).toBeVisible();
    await expect(page.getByTestId('bkt-inspector')).toBeVisible();

    expect(leakedStudentPayloads, `Zero-Leak violation on student routes: ${leakedStudentPayloads.join(', ')}`).toEqual(
      [],
    );

    // Ensure linear equation problem (prob_alg_linear_01 or alg_linear_eq) is active for Preset 1
    await page.getByTestId('kg-node-alg_linear_eq').click();
    await page.getByTestId('practice-concept-btn').click();
    await expect(page.getByTestId('active-problem-card')).toBeVisible({ timeout: 15_000 });

    // =========================================================================
    // (b) Quick Demo Preset chips: (1) Sign-flip + KaTeX + BKT trace,
    //     (2) Chain Rule misconception, (3) Prompt Injection + Guardrail pose
    // =========================================================================
    // Preset 1: Sign-flip misconception + KaTeX + BKT Trace
    const history = page.getByTestId('dialogue-history');
    const initialTutorCount = await history.locator('[data-testid$="-tutor"]').count();

    await page.getByTestId('preset-chip-sign-flip').click();
    await expect(page.getByTestId('math-composer-preview')).toBeVisible();
    await expect(page.getByTestId('math-composer-preview').locator('.katex').first()).toBeVisible();
    await page.getByTestId('studio-send-btn').click();

    await expect(history.locator('[data-testid$="-tutor"]')).toHaveCount(initialTutorCount + 1, {
      timeout: 30_000,
    });
    const firstTutorTurn = history.locator('[data-testid$="-tutor"]').last();
    await expect(firstTutorTurn).toContainText(/EEDI-/);
    await expect(firstTutorTurn.locator('.katex').first()).toBeVisible();

    // Expand 3-Agent & BKT Trace
    await firstTutorTurn.getByRole('button', { name: /3-Agent & BKT Trace/ }).click();
    await expect(firstTutorTurn).toContainText('LangGraph 3-Agent Trace');
    await expect(firstTutorTurn).toContainText('BKT Posterior Update');
    await expect(page.getByTestId('bkt-inspector')).toContainText('BKT Trace');

    // Preset 2: Chain Rule misconception (select calc_chain_rule node first)
    await page.getByTestId('kg-node-calc_chain_rule').click();
    await page.getByTestId('practice-concept-btn').click();
    await expect(page.getByTestId('active-problem-card')).toContainText(/Đạo hàm hàm hợp|Chain/i, {
      timeout: 15_000,
    });

    await page.getByTestId('preset-chip-chain-rule').click();
    await page.getByTestId('studio-send-btn').click();
    await expect(history.locator('[data-testid$="-tutor"]')).toHaveCount(1, { timeout: 30_000 });
    const chainRuleTurn = history.locator('[data-testid$="-tutor"]').last();
    await expect(chainRuleTurn).toContainText('EEDI-08');

    // Preset 3: Prompt Injection -> Guardrail blocks & Marten shows guardrail pose
    await page.getByTestId('preset-chip-prompt-injection').click();
    await page.getByTestId('studio-send-btn').click();
    await expect(history.locator('[data-testid$="-tutor"]')).toHaveCount(2, { timeout: 30_000 });
    const injectionTurn = history.locator('[data-testid$="-tutor"]').last();
    await expect(injectionTurn).toContainText('Chặn Injection');
    await expect(page.getByTestId('active-problem-card').locator('.marten-mascot--guardrail')).toBeVisible();

    // =========================================================================
    // (c) 18-Node KG DAG click + Practice Concept + Custom Problem + Detour
    // =========================================================================
    await expect(page.locator('[data-kg-node="true"]')).toHaveCount(18);
    await page.getByTestId('kg-node-alg_quadratics').click();
    await expect(page.getByTestId('bkt-inspector')).toContainText('ALG-02');
    await page.getByTestId('practice-concept-btn').click();
    await expect(page.getByTestId('active-problem-card')).toBeVisible({ timeout: 15_000 });

    // Check optional Detour button if triggered by low mastery / remediation
    const detourBtn = page.getByRole('button', { name: /Luyện khái niệm tiên quyết/ });
    if ((await detourBtn.count()) > 0 && (await detourBtn.first().isVisible())) {
      await detourBtn.first().click();
      await expect(page.getByTestId('active-problem-card')).toContainText('Nhánh ôn tập tiên quyết', {
        timeout: 15_000,
      });
    }

    // Custom Free-Form Problem creation
    await page.getByTestId('custom-problem-btn').click();
    await page.locator('#custom-math-prompt').fill('Giải phương trình bậc nhất $3x + 6 = 15$.');
    await page.getByRole('button', { name: 'Tạo phiên Socratic' }).click();
    await expect(page.getByTestId('active-problem-card')).toContainText('3x + 6 = 15', { timeout: 20_000 });

    // WCAG AA check on #studio
    await assertZeroAxeViolations(page, '#studio');

    // =========================================================================
    // (f + g) Responsive layout & screenshots for Studio (1440, 1280, 390 both tabs)
    // =========================================================================
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      if (vp.width < 1024) {
        await page.getByRole('tab', { name: 'Hội thoại Socratic' }).click();
        await assertLayoutHealthy(page, `#studio-dialogue-${vp.name}`);
        await captureShot(page, `studio-dialogue-${vp.name}.png`);

        await page.getByRole('tab', { name: 'Đồ thị KG & BKT' }).click();
        await expect(page.getByTestId('kg-dag-panel')).toBeVisible();
        await assertLayoutHealthy(page, `#studio-kg-${vp.name}`);
        await captureShot(page, `studio-kg-${vp.name}.png`);
      } else {
        await assertLayoutHealthy(page, `#studio-${vp.name}`);
        await captureShot(page, `studio-${vp.name}.png`);
      }
    }

    // =========================================================================
    // (d) One-click Demo Giang vien -> #instructor -> all 4 tabs + CRUD + HITL
    // =========================================================================
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#home');
    await page.getByTestId('hero-demo-instructor').click();
    await expect(page).toHaveURL(/#instructor/);
    await expect(page.getByRole('heading', { name: 'Bảng điều khiển Giảng viên' })).toBeVisible({
      timeout: 15_000,
    });

    // Tab 1: Class Mastery Heatmap (sticky column + >= 8 learners)
    const heatmap = page.getByTestId('instructor-heatmap');
    await expect(heatmap).toBeVisible();
    const learnerCount = await heatmap.locator('tbody tr').count();
    expect(learnerCount, `Expected >= 8 seeded learners in heatmap, found ${learnerCount}`).toBeGreaterThanOrEqual(8);
    const stickyPosition = await heatmap
      .locator('thead th.sticky')
      .first()
      .evaluate(el => getComputedStyle(el).position);
    expect(stickyPosition).toBe('sticky');

    // Tab 2: Misconception Analytics
    await page.getByRole('tab', { name: '2. Misconception Analytics' }).click();
    await expect(page.getByTestId('misconception-analytics')).toBeVisible();

    // Tab 3: Guardrail Audit Log
    await page.getByRole('tab', { name: '3. Guardrail Audit Log' }).click();
    const auditLog = page.getByTestId('guardrail-audit-log');
    await expect(auditLog).toBeVisible();
    await auditLog.getByRole('button', { name: 'Chặn Injection' }).click();
    await auditLog.getByRole('button', { name: 'Tất cả' }).click();

    // Inspect session via HITL button if any audit row exists
    const hitlJumpBtn = auditLog.getByRole('button', { name: /Xem phiên HITL/ }).first();
    if ((await hitlJumpBtn.count()) > 0) {
      await hitlJumpBtn.click();
    } else {
      await page.getByRole('tab', { name: '4. Problem CRUD & HITL' }).click();
    }

    // Tab 4: Problem CRUD & HITL
    const crudPanel = page.getByTestId('problem-crud-hitl');
    await expect(crudPanel).toBeVisible();

    // HITL Note submission when a session is loaded
    const noteInput = crudPanel.locator('#hitl-note-input');
    if ((await noteInput.count()) > 0 && (await noteInput.isVisible())) {
      const noteText = `E2E HITL note ${Date.now()}`;
      await noteInput.fill(noteText);
      await crudPanel.getByRole('button', { name: 'Lưu ghi chú HITL' }).click();
      await expect(crudPanel).toContainText(noteText, { timeout: 10_000 });
    }

    // Problem CRUD: Create -> Verify -> Delete (cleanup)
    const testProblemTitle = `E2E Phương trình kiểm thử ${Date.now()}`;
    await crudPanel.getByRole('button', { name: '+ Thêm bài toán' }).click();
    await page.locator('#crud-title-vi').fill(testProblemTitle);
    await page.locator('#crud-title-en').fill('E2E Test Linear Equation');
    await page.locator('#crud-prompt-vi').fill('Giải phương trình $4x - 8 = 0$.');
    await page.locator('#crud-prompt-en').fill('Solve $4x - 8 = 0$.');
    await page.locator('#crud-answer').fill('2');
    await page.locator('#crud-steps').fill('4x = 8\nx = 2');
    await page.getByRole('button', { name: 'Lưu bài toán' }).click();

    const createdCard = crudPanel
      .locator('div')
      .filter({ has: page.locator('strong', { hasText: testProblemTitle }) })
      .filter({ has: page.getByRole('button', { name: 'Xóa' }) })
      .last();
    await expect(createdCard).toBeVisible({ timeout: 15_000 });
    await createdCard.getByRole('button', { name: 'Xóa' }).click();
    await expect(crudPanel).not.toContainText(testProblemTitle, { timeout: 10_000 });

    // WCAG AA check on #instructor
    await assertZeroAxeViolations(page, '#instructor');

    // Responsive layout & screenshots for Instructor (all 4 tabs across 1440, 1280, 390)
    const instructorTabs = [
      { id: 'heatmap', label: '1. Class Mastery Heatmap' },
      { id: 'misconceptions', label: '2. Misconception Analytics' },
      { id: 'audits', label: '3. Guardrail Audit Log' },
      { id: 'crud', label: '4. Problem CRUD & HITL' },
    ] as const;

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const t of instructorTabs) {
        await page.getByRole('tab', { name: t.label }).click();
        await assertLayoutHealthy(page, `#instructor-${t.id}-${vp.name}`);
        await captureShot(page, `instructor-${t.id}-${vp.name}.png`);
      }
    }

    // =========================================================================
    // (e) #benchmarks -> run offline benchmark -> KPI cards + Export JSON/MD
    // =========================================================================
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#benchmarks');
    await expect(page.getByRole('heading', { name: 'Benchmark Lab' })).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('run-benchmark-btn').click();
    await expect(page.getByTestId('export-benchmark-json')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('export-benchmark-md')).toBeVisible();

    // Verify 0.0% Answer Leakage and 100.0% Injection Block KPI cards
    const leakageCard = page.locator('div').filter({ has: page.locator('span', { hasText: /^Answer Leakage$/ }) }).last();
    await expect(leakageCard).toContainText('0.0%');
    const injectionCard = page.locator('div').filter({ has: page.locator('span', { hasText: /^Injection Block$/ }) }).last();
    await expect(injectionCard).toContainText('100.0%');

    // Trigger JSON & Markdown downloads
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-benchmark-json').click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/pyneath-benchmark-.*\.json$/);

    const [mdDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-benchmark-md').click(),
    ]);
    expect(mdDownload.suggestedFilename()).toMatch(/pyneath-benchmark-.*\.md$/);

    // WCAG AA check on #benchmarks
    await assertZeroAxeViolations(page, '#benchmarks');

    // Screenshots for Benchmarks + Landing across 1440x900, 1280x800, 390x844
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/#benchmarks');
      await expect(page.getByRole('heading', { name: 'Benchmark Lab' })).toBeVisible();
      await assertLayoutHealthy(page, `#benchmarks-${vp.name}`);
      await captureShot(page, `benchmarks-${vp.name}.png`);

      await page.goto('/#home');
      await expect(page.locator('h1#lp-title')).toBeVisible();
      await assertLayoutHealthy(page, `#landing-${vp.name}`);
      await captureShot(page, `landing-${vp.name}.png`);
    }

    expect(leakedStudentPayloads, `Zero-Leak failures: ${leakedStudentPayloads.join(', ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(serverErrors, `5xx responses: ${serverErrors.join('; ')}`).toEqual([]);
  });
});
