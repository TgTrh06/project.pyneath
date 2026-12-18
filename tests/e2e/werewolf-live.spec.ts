import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function registerAccount(page: Page, email: string, password: string, role: 'player' | 'admin') {
  await page.goto('/#register');
  await page.getByLabel('Email').fill(email);
  await page.locator('#auth-password').fill(password);
  await page.locator('#auth-confirm').fill(password);
  await page.locator('#auth-role').selectOption(role);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByRole('heading', { name: 'Sảnh Làng Rừng Thông' })).toBeVisible({ timeout: 15_000 });
}

async function dismissRoleRevealIfPresent(page: Page) {
  const revealBtn = page.getByTestId('dismiss-role-reveal-btn');
  if (await revealBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
    await revealBtn.click();
  }
}

async function collectAxeViolations(page: Page, contextLabel: string, out: Array<{ context: string; violations: unknown[] }>) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  if (result.violations.length > 0) {
    out.push({ context: contextLabel, violations: result.violations });
  }
}

test('full CHAT-39 online multiplayer E2E: Guest invite #join/CODE, Waiting Room, Game Stage, ACL isolation, citations, F5 resume, Drawer Inspector, Settings, God-View & Tournament', async ({ browser }) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  const password = 'pyneath-werewolf-e2e-password';

  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  const guestPage = await guestContext.newPage();

  const hostErrors: string[] = [];
  const guestErrors: string[] = [];
  const axeFailures: Array<{ context: string; violations: unknown[] }> = [];
  hostPage.on('console', msg => { if (msg.type() === 'error') hostErrors.push(msg.text()); });
  hostPage.on('pageerror', err => hostErrors.push(err.message));
  guestPage.on('console', msg => { if (msg.type() === 'error') guestErrors.push(msg.text()); });
  guestPage.on('pageerror', err => guestErrors.push(err.message));

  try {
    // 1. Register Host (admin)
    await registerAccount(hostPage, `host-${stamp}@pine.test`, password, 'admin');

    // 2. Host creates 6-player Human+AI Mix room -> enters Waiting Room
    await hostPage.getByTestId('quick-demo-btn').click();
    await expect(hostPage.getByTestId('waiting-seat-ring')).toBeVisible({ timeout: 15_000 });
    await expect(hostPage.getByTestId('role-configurator')).toBeVisible();
    const roomUrl = hostPage.url();
    const roomIdMatch = roomUrl.match(/#room\/([0-9a-f-]{36})/);
    expect(roomIdMatch).not.toBeNull();
    const roomId = roomIdMatch![1];

    const codeText = await hostPage.getByTestId('gm-narrator-banner').innerText();
    const codeMatch = codeText.match(/Mã:\s*([A-Z0-9]{6})/);
    expect(codeMatch).not.toBeNull();
    const roomCode = codeMatch![1];

    // 3. Guest opens direct invite link #join/<CODE> -> sees invite banner -> joins with nickname ONLY (no password!)
    await guestPage.goto(`/#join/${roomCode}`);
    await expect(guestPage.getByTestId('invite-code-banner')).toContainText(roomCode, { timeout: 15_000 });
    await guestPage.getByTestId('guest-name-input').fill('Khách Cú Đêm');
    await guestPage.getByTestId('guest-play-btn').click();
    await expect(guestPage.getByTestId('waiting-seat-ring')).toBeVisible({ timeout: 15_000 });

    // 3b. Waiting Room: AI Persona badges + 3 House Rules switches (interactive for host, disabled/read-only for guest)
    await expect(hostPage.locator('[data-testid^="seat-persona-"]')).toHaveCount(4, { timeout: 15_000 });
    await expect(guestPage.locator('[data-testid^="seat-persona-"]')).toHaveCount(4, { timeout: 15_000 });
    await expect(hostPage.locator('[data-testid^="seat-persona-"]').first()).toHaveText(/Phân tích|Quyết liệt|Thận trọng|Lươn lẹo|Đồng cảm/);

    const hostRevealSwitch = hostPage.getByTestId('house-rule-reveal-role');
    const hostTieSwitch = hostPage.getByTestId('house-rule-tie-break');
    const hostWitchSwitch = hostPage.getByTestId('house-rule-witch-self-heal');
    const guestRevealSwitch = guestPage.getByTestId('house-rule-reveal-role');
    const guestTieSwitch = guestPage.getByTestId('house-rule-tie-break');
    const guestWitchSwitch = guestPage.getByTestId('house-rule-witch-self-heal');

    await expect(hostRevealSwitch).toBeEnabled();
    await expect(hostTieSwitch).toBeEnabled();
    await expect(hostWitchSwitch).toBeEnabled();
    await expect(guestRevealSwitch).toBeDisabled();
    await expect(guestTieSwitch).toBeDisabled();
    await expect(guestWitchSwitch).toBeDisabled();

    await expect(hostRevealSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(hostTieSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(hostWitchSwitch).toHaveAttribute('aria-checked', 'true');

    await hostRevealSwitch.click();
    await expect(hostRevealSwitch).toHaveAttribute('aria-checked', 'false', { timeout: 10_000 });
    await expect(guestRevealSwitch).toHaveAttribute('aria-checked', 'false', { timeout: 10_000 });
    await hostRevealSwitch.click();
    await expect(hostRevealSwitch).toHaveAttribute('aria-checked', 'true', { timeout: 10_000 });

    await hostTieSwitch.click();
    await expect(hostTieSwitch).toHaveAttribute('aria-checked', 'true', { timeout: 10_000 });
    await hostWitchSwitch.click();
    await expect(hostWitchSwitch).toHaveAttribute('aria-checked', 'false', { timeout: 10_000 });
    await hostWitchSwitch.click();
    await expect(hostWitchSwitch).toHaveAttribute('aria-checked', 'true', { timeout: 10_000 });

    await collectAxeViolations(hostPage, 'waiting-room', axeFailures);

    // 4. Host starts game -> Night 1 & Dark theme automatically activate! Dismiss Role Reveal overlays.
    await hostPage.getByTestId('start-game-btn').click();
    await expect(hostPage.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 });
    await expect(guestPage.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 15_000 });
    await dismissRoleRevealIfPresent(hostPage);
    await dismissRoleRevealIfPresent(guestPage);
    await expect(guestPage.getByTestId('secret-role-card')).toBeVisible();
    await expect(guestPage.getByTestId('village-clearing-stage')).toBeVisible();
    await expect(hostPage.getByTestId('forest-clearing-canvas')).toBeVisible();
    await expect(hostPage.getByTestId('village-seat-card-0')).toBeVisible();
    await expect(hostPage.getByTestId('toggle-chat-panel-btn')).toBeVisible();

    // Top HUD 1-tap SFX & TTS toggles
    const sfxBtn = hostPage.getByTestId('toggle-sfx-btn');
    const ttsBtn = hostPage.getByTestId('toggle-tts-btn');
    await expect(sfxBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(ttsBtn).toHaveAttribute('aria-pressed', 'false');
    await sfxBtn.click();
    await expect(sfxBtn).toHaveAttribute('aria-pressed', 'false');
    await sfxBtn.click();
    await expect(sfxBtn).toHaveAttribute('aria-pressed', 'true');
    await ttsBtn.click();
    await expect(ttsBtn).toHaveAttribute('aria-pressed', 'true');
    await ttsBtn.click();
    await expect(ttsBtn).toHaveAttribute('aria-pressed', 'false');

    // Pause Auto-Flow on Host so E2E controls phase transitions deterministically without timer race
    const toggleBtn = hostPage.getByTestId('autoflow-toggle-btn');
    if ((await toggleBtn.innerText()).includes('Tạm dừng')) {
      await toggleBtn.click();
    }

    // 5. Strict Secret ACL check: Guest player CANNOT view God-View (403 -> ACL lock card inside Slide-Over Drawer)
    const rawGodResp = await guestContext.request.get(`http://127.0.0.1:4173/api/v1/werewolf/rooms/${roomId}/god-view`);
    expect(rawGodResp.status()).toBe(403);
    await guestPage.getByTestId('open-inspector-btn').click();
    await expect(guestPage.getByTestId('inspector-drawer')).toBeVisible({ timeout: 15_000 });
    await expect(guestPage.getByTestId('god-view-acl-locked')).toBeVisible({ timeout: 15_000 });
    await guestPage.getByRole('button', { name: 'Quay lại bàn chơi' }).click();
    await expect(guestPage.getByTestId('inspector-drawer')).toHaveCount(0);
    await expect(guestPage.getByTestId('secret-role-card')).toBeVisible();

    // Non-wolf cannot see or post to werewolf channel
    const playerRoleText = await guestPage.getByTestId('secret-role-card').innerText();
    if (!playerRoleText.includes('Ma Sói')) {
      await expect(guestPage.getByTestId('tab-werewolf-chat')).toHaveCount(0);
    }

    // 6. Trigger AI Night actions + Advance to Day 1 Discussion -> Light theme automatically activates!
    await hostPage.getByTestId('ai-turn-btn').click();
    await hostPage.waitForTimeout(300);
    await hostPage.getByTestId('advance-phase-btn').click();
    await expect(hostPage.locator('html')).toHaveAttribute('data-theme', 'light', { timeout: 15_000 });
    await expect(guestPage.locator('html')).toHaveAttribute('data-theme', 'light', { timeout: 15_000 });
    await collectAxeViolations(hostPage, 'game-room-day', axeFailures);

    // 7. Alive human posts Vietnamese discussion chat + AI players discuss + Thread Disentanglement citation jump
    const guestCanChat = await guestPage.getByTestId('chat-input').isEnabled();
    const speakerPage = guestCanChat ? guestPage : hostPage;
    await speakerPage.getByTestId('chat-input').fill('Tôi nghi ngờ Cú Đêm vì tối qua quá im lặng!');
    await speakerPage.getByTestId('chat-send-btn').click();
    await expect(hostPage.getByTestId('chat-feed')).toContainText('Tôi nghi ngờ Cú Đêm', { timeout: 15_000 });
    await expect(guestPage.getByTestId('chat-feed')).toContainText('Tôi nghi ngờ Cú Đêm', { timeout: 15_000 });

    await hostPage.getByTestId('ai-turn-btn').click();
    const firstCitation = hostPage.locator('[data-testid^="cite-jump-"]').first();
    await expect(firstCitation).toBeVisible({ timeout: 15_000 });
    const citeTestId = await firstCitation.getAttribute('data-testid');
    const targetMsgId = citeTestId!.replace('cite-jump-', '');
    await firstCitation.click();
    await expect(hostPage.locator(`[data-message-id="${targetMsgId}"]`)).toBeVisible();

    // 8. Move to Day Vote + trigger AI votes (creating real Voting Graph edges!)
    await hostPage.getByTestId('advance-phase-btn').click();
    await hostPage.getByTestId('ai-turn-btn').click();
    await expect(hostPage.getByTestId('chat-feed')).toContainText('đã bỏ phiếu', { timeout: 15_000 });

    // 9. F5 Reload Resume Verification on BOTH Host and Guest Player
    await hostPage.reload();
    await guestPage.reload();
    await expect(hostPage.getByTestId('gm-narrator-banner')).toBeVisible({ timeout: 15_000 });
    await expect(guestPage.getByTestId('secret-role-card')).toBeVisible({ timeout: 15_000 });
    await expect(hostPage.getByTestId('chat-feed')).toContainText('Tôi nghi ngờ Cú Đêm');

    // 10. Slide-Over Voting Graph SVG check
    await hostPage.getByTestId('open-inspector-btn').click();
    await expect(hostPage.getByTestId('voting-graph-svg')).toBeVisible({ timeout: 15_000 });
    const nodeCount = await hostPage.locator('[data-testid^="vote-node-"]').count();
    expect(nodeCount).toBe(6);
    await hostPage.getByRole('button', { name: 'Quay lại bàn chơi' }).click();

    // 11. Settings cleanup verification (Tùy chọn Trò chơi + SFX/TTS switches present, ZERO Pomodoro)
    await hostPage.goto('/#settings');
    await expect(hostPage.getByTestId('game-preferences-panel')).toBeVisible({ timeout: 15_000 });
    await expect(hostPage.getByTestId('pref-switch-sfxEnabled')).toBeVisible();
    await expect(hostPage.getByTestId('pref-switch-ttsNarratorEnabled')).toBeVisible();
    await expect(hostPage.locator('body')).not.toContainText('Pomodoro');

    // 12. Admin Spectator God-View + Post-Game Replay Timeline, Suspicion Heatmap & Detective Report via ai_arena
    await hostPage.goto('/#lobby');
    await expect(hostPage.getByRole('heading', { name: 'Sảnh Làng Rừng Thông' })).toBeVisible();
    await hostPage.locator('#room-mode').selectOption('ai_arena');
    await hostPage.getByTestId('create-room-btn').click();
    await expect(hostPage.getByTestId('start-game-btn')).toBeVisible({ timeout: 15_000 });
    const arenaUrl = hostPage.url();
    const arenaRoomId = arenaUrl.match(/#room\/([0-9a-f-]{36})/)![1];

    await hostPage.getByTestId('start-game-btn').click();
    await expect(hostPage.getByTestId('ai-turn-btn')).toBeVisible({ timeout: 15_000 });
    const arenaToggle = hostPage.getByTestId('autoflow-toggle-btn');
    if ((await arenaToggle.innerText()).includes('Tạm dừng')) {
      await arenaToggle.click();
    }

    await hostPage.getByTestId('ai-turn-btn').click();
    await expect(hostPage.getByTestId('ai-turn-btn')).toBeEnabled({ timeout: 15_000 });
    await hostPage.getByTestId('advance-phase-btn').click();
    await expect(hostPage.getByTestId('advance-phase-btn')).toBeEnabled({ timeout: 15_000 });
    await hostPage.getByTestId('ai-turn-btn').click();
    await expect(hostPage.getByTestId('ai-turn-btn')).toBeEnabled({ timeout: 15_000 });

    // Mid-game Admin God-View check
    await hostPage.getByTestId('open-inspector-btn').click();
    await expect(hostPage.getByTestId('god-view-unlocked')).toBeVisible({ timeout: 15_000 });
    await expect(hostPage.locator('[data-testid^="god-seat-persona-"]')).toHaveCount(6);
    await expect(hostPage.getByTestId('replay-timeline-panel')).toBeVisible();
    await expect(hostPage.getByTestId('suspicion-heatmap')).toBeVisible();
    await hostPage.getByRole('button', { name: 'Quay lại bàn chơi' }).click();

    // Drive AI Arena deterministically to Victory
    for (let step = 0; step < 30; step++) {
      if (await hostPage.getByTestId('victory-overlay').isVisible().catch(() => false)) {
        break;
      }
      const aiBtn = hostPage.getByTestId('ai-turn-btn');
      if (await aiBtn.isVisible().catch(() => false)) {
        await aiBtn.click();
        await hostPage.waitForFunction(
          () => Boolean(document.querySelector('[data-testid="victory-overlay"]'))
            || !document.querySelector('[data-testid="ai-turn-btn"]')?.hasAttribute('disabled'),
          null,
          { timeout: 15_000 },
        );
      }
      if (await hostPage.getByTestId('victory-overlay').isVisible().catch(() => false)) {
        break;
      }
      const headerText = await hostPage.locator('header').innerText();
      if (!headerText.includes('Phát súng cuối')) {
        const advBtn = hostPage.getByTestId('advance-phase-btn');
        if (await advBtn.isVisible().catch(() => false)) {
          await advBtn.click();
          await hostPage.waitForFunction(
            () => Boolean(document.querySelector('[data-testid="victory-overlay"]'))
              || !document.querySelector('[data-testid="advance-phase-btn"]')?.hasAttribute('disabled'),
            null,
            { timeout: 15_000 },
          );
        }
      }
    }

    await expect(hostPage.getByTestId('victory-overlay')).toBeVisible({ timeout: 15_000 });
    await collectAxeViolations(hostPage, 'victory-overlay', axeFailures);

    // VictoryOverlay Copy Replay Link button clickable without pageerror
    const copyReplayBtn = hostPage.getByTestId('copy-replay-link-btn');
    await expect(copyReplayBtn).toBeVisible();
    await copyReplayBtn.click();

    // Open full-page Inspector (#inspector/<id>) from VictoryOverlay -> Drawer
    await hostPage.getByTestId('victory-inspector-btn').click();
    await expect(hostPage.getByTestId('god-view-unlocked')).toBeVisible({ timeout: 15_000 });
    await hostPage.getByRole('button', { name: 'Mở toàn trang Inspector →' }).click();
    await expect(hostPage).toHaveURL(new RegExp(`#inspector/${arenaRoomId}$`), { timeout: 15_000 });
    await expect(hostPage.getByTestId('god-view-unlocked')).toBeVisible({ timeout: 15_000 });
    await expect(hostPage.locator('[data-testid^="god-seat-persona-"]')).toHaveCount(6);

    // Replay Timeline scrubber + Suspicion Heatmap + Detective Report
    const timeline = hostPage.getByTestId('replay-timeline-panel');
    await expect(timeline).toBeVisible();
    await expect(hostPage.getByTestId('replay-step-0')).toBeVisible();
    await expect(hostPage.getByTestId('replay-step-1')).toBeVisible();
    await hostPage.getByTestId('replay-step-0').click();
    await expect(hostPage.getByTestId('replay-step-0')).toHaveAttribute('aria-pressed', 'true');
    await hostPage.getByTestId('replay-next-btn').click();
    await expect(hostPage.getByTestId('replay-step-1')).toHaveAttribute('aria-pressed', 'true');

    const heatmap = hostPage.getByTestId('suspicion-heatmap');
    await expect(heatmap).toBeVisible();
    await expect(heatmap.locator('[data-testid^="heatmap-row-"]')).toHaveCount(6);
    await expect(heatmap).toContainText('%');

    const detectiveReport = hostPage.getByTestId('detective-report');
    await expect(detectiveReport).toBeVisible();
    await expect(detectiveReport).toContainText('Báo cáo Thám tử');
    await expect(detectiveReport).toContainText('Brier tổng:');
    await expect(detectiveReport).toContainText('Bước ngoặt');
    await expect(detectiveReport).toContainText('MVP');
    await expect(detectiveReport).toContainText('Brier Score Calibration');

    const firstDetectiveCite = detectiveReport.locator('[data-testid^="key-cite-"]').first();
    if (await firstDetectiveCite.isVisible().catch(() => false)) {
      const keyCiteId = (await firstDetectiveCite.getAttribute('data-testid'))!.replace('key-cite-', '');
      await firstDetectiveCite.click();
      await expect(hostPage.locator(`[data-god-message-id="${keyCiteId}"]`)).toBeVisible();
    }

    await collectAxeViolations(hostPage, 'post-game-inspector', axeFailures);

    // 13. Tournament Arena & Safety Benchmark
    await hostPage.goto('/#tournament');
    await expect(hostPage.getByTestId('run-tournament-btn')).toBeVisible({ timeout: 15_000 });
    await hostPage.locator('#tour-games').fill('3');
    await hostPage.getByTestId('run-tournament-btn').click();
    await expect(hostPage.getByTestId('tournament-report')).toBeVisible({ timeout: 30_000 });
    await expect(hostPage.getByTestId('tournament-report')).toContainText('0.00%');
    await expect(hostPage.getByTestId('tournament-report')).toContainText('tom_multi_agent');
    await expect(hostPage.getByTestId('tournament-report')).toContainText('Brier Score');

    expect(hostErrors, `Host console/page errors: ${hostErrors.join('; ')}`).toEqual([]);
    expect(guestErrors, `Guest console/page errors: ${guestErrors.join('; ')}`).toEqual([]);
    expect(axeFailures, `WCAG AA violations: ${JSON.stringify(axeFailures, null, 2)}`).toEqual([]);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
