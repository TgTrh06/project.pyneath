import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';
const DEMO_PROJECT_ID = '00000000-0000-4000-8000-000000000101';
const SECOND_PROJECT_ID = '00000000-0000-4000-8000-000000000102';
const THIRD_PROJECT_ID = '00000000-0000-4000-8000-000000000103';
const CHANGESET_ID = '00000000-0000-4000-8000-000000000701';

const traceEvents = [
  { node: 'supervisor', status: 'completed', summary: 'Định tuyến phân rã RAG + CP-SAT', loopIteration: 1, durationMs: 4, timestamp: '2026-12-10T08:00:00.000Z' },
  { node: 'rag_decomposer', status: 'completed', summary: 'Trích xuất 2 nút Task DAG', loopIteration: 1, durationMs: 12, timestamp: '2026-12-10T08:00:01.000Z' },
  { node: 'bayesian_calibrator', status: 'completed', summary: 'Hiệu chỉnh x1.28', loopIteration: 1, durationMs: 3, timestamp: '2026-12-10T08:00:02.000Z' },
  { node: 'cpsat_optimizer', status: 'completed', summary: 'Tối ưu 2 khối lịch không chồng lấn', loopIteration: 1, durationMs: 18, timestamp: '2026-12-10T08:00:03.000Z' },
  { node: 'habit_focus_coach', status: 'completed', summary: 'Đề xuất Pomodoro 35/5p', loopIteration: 1, durationMs: 2, timestamp: '2026-12-10T08:00:04.000Z' },
  { node: 'critic_verifier', status: 'completed', summary: '0 vi phạm DAG/NoOverlap', loopIteration: 1, durationMs: 2, timestamp: '2026-12-10T08:00:05.000Z' },
];

test('supports Botanical Notepad tabs, single-focus workspace, stealth routes, and passes Axe WCAG AA checks', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Primary desktop workspace E2E suite');

  let seeded = false;
  let changeSetStatus: 'pending' | 'applied' | 'undone' = 'pending';
  let hasChangeSet = false;
  let savedEvaluation: Record<string, unknown> | null = null;
  let habitToggleCount = 0;
  let activeFocusSession: Record<string, unknown> | null = null;
  let hasChatThread = false;
  let lastChatPrompt = '';
  const FOCUS_SESSION_ID = '00000000-0000-4000-8000-000000000901';
  const CHAT_THREAD_ID = '00000000-0000-4000-8000-000000000771';

  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const habit1Dates = [
    new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10),
    new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10),
  ];
  const habit2Dates = [yesterdayStr, todayStr];

  const demoHabits = () => [
    {
      id: '00000000-0000-4000-8000-000000000501',
      title: 'Chạy bộ buổi sáng',
      description: 'Duy trì thể lực trước giờ làm việc.',
      frequency: 'daily',
      targetPerWeek: 7,
      reminderTime: '07:30',
      archived: false,
      currentStreak: habit1Dates.includes(todayStr) ? 1 : 0,
      bestStreak: 4,
      completedToday: habit1Dates.includes(todayStr),
      recentDates: [...habit1Dates],
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '00000000-0000-4000-8000-000000000502',
      title: 'Đọc sách chuyên môn',
      description: '30 phút mỗi tối.',
      frequency: 'daily',
      targetPerWeek: 7,
      reminderTime: '21:30',
      archived: false,
      currentStreak: 2,
      bestStreak: 6,
      completedToday: true,
      recentDates: [...habit2Dates],
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  const demoTelemetry = [
    {
      id: '00000000-0000-4000-8000-000000000601',
      sessionId: null,
      taskId: null,
      category: 'coding',
      plannedMinutes: 40,
      actualFocusSeconds: 2700,
      interruptionCount: 0,
      completed: true,
      startedAt: `${todayStr}T03:00:00.000Z`,
      handoverNote: null,
      recordedAt: `${todayStr}T03:45:00.000Z`,
    },
    {
      id: '00000000-0000-4000-8000-000000000602',
      sessionId: null,
      taskId: null,
      category: 'deep_work',
      plannedMinutes: 50,
      actualFocusSeconds: 3600,
      interruptionCount: 1,
      completed: true,
      startedAt: `${yesterdayStr}T08:00:00.000Z`,
      handoverNote: null,
      recordedAt: `${yesterdayStr}T09:00:00.000Z`,
    },
  ];

  const demoProjects = [
    {
      id: DEMO_PROJECT_ID,
      title: 'Phát triển sản phẩm Q1',
      goal: 'Hoàn thiện luồng lõi và tối ưu hiệu năng Q1.',
      deadline: '2026-12-24T08:00:00.000Z',
      status: 'active',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: SECOND_PROJECT_ID,
      title: 'Nghiên cứu & Báo cáo kỹ thuật',
      goal: 'Tổng hợp số liệu đo đạc và báo cáo tuần.',
      deadline: '2026-12-20T08:00:00.000Z',
      status: 'active',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: THIRD_PROJECT_ID,
      title: 'Học chuyên sâu Kiến trúc hệ thống',
      goal: 'Ghi chú thiết kế hệ thống chịu lỗi.',
      deadline: '2026-12-30T08:00:00.000Z',
      status: 'active',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  const demoTasks = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      projectId: DEMO_PROJECT_ID,
      title: 'Chốt phạm vi tính năng & kiến trúc dữ liệu',
      description: 'Rà soát đặc tả',
      category: 'reading',
      cognitiveLoad: 2,
      estimatedMinutes: 30,
      calibratedMinutes: 34,
      priority: 'high',
      status: 'todo',
      deadline: '2026-12-24T08:00:00.000Z',
      dependsOnTaskIds: [],
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      projectId: SECOND_PROJECT_ID,
      title: 'Tổng hợp số liệu đo lường tuần qua',
      description: 'Báo cáo hiệu năng',
      category: 'deep_work',
      cognitiveLoad: 3,
      estimatedMinutes: 45,
      calibratedMinutes: 54,
      priority: 'high',
      status: 'todo',
      deadline: '2026-12-20T08:00:00.000Z',
      dependsOnTaskIds: [],
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  const makeChangeSet = () => ({
    id: CHANGESET_ID,
    projectId: DEMO_PROJECT_ID,
    userPrompt: 'Tách bước và xếp lịch sáng nay giúp mình',
    status: changeSetStatus,
    plan: {
      summaryMarkdown: '### Kế hoạch đề xuất\n- Giữ thói quen cố định và xếp 1 khối tập trung sâu.',
      tasksToUpsert: [
        {
          tempId: 't-e2e-1',
          existingTaskId: null,
          projectId: DEMO_PROJECT_ID,
          title: 'Kiểm thử luồng lập lịch đầu cuối',
          description: null,
          category: 'coding',
          cognitiveLoad: 2,
          estimatedMinutes: 30,
          calibratedMinutes: 35,
          priority: 'high',
          deadline: null,
          dependsOnTempIds: [],
        },
      ],
      scheduleBlocksToReplace: [
        {
          taskTempId: 't-e2e-1',
          existingTaskId: null,
          title: 'Kiểm thử luồng lập lịch đầu cuối',
          startAt: '2026-12-10T08:00:00.000Z',
          endAt: '2026-12-10T08:35:00.000Z',
          rationale: 'Giờ tập trung cao',
        },
      ],
      pomodoroAdvice: { recommendedWorkMinutes: 35, recommendedBreakMinutes: 5, note: 'Nhịp 35/5 tối ưu' },
      criticPassed: true,
      criticViolationsFixed: 0,
    },
    trace: traceEvents,
    createdAt: '2026-12-10T08:00:05.000Z',
    updatedAt: '2026-12-10T08:01:00.000Z',
  });

  await page.route('**/api/v1/**', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = req.method();

    if (path === '/auth/session') {
      return route.fulfill({
        json: { authenticated: true, account: { id: ACCOUNT_ID, email: 'user@example.test' }, csrfToken: 'a'.repeat(64) },
      });
    }
    if (path === '/profile' || path === '/me/profile') {
      return route.fulfill({ json: { profile: { displayName: 'Minh Anh', timezone: 'Asia/Ho_Chi_Minh' } } });
    }
    if (path === '/preferences' || path === '/me/preferences') {
      return route.fulfill({ json: { preferences: { focusPreset: null } } });
    }
    if (path === '/me/return') {
      return route.fulfill({
        json: {
          profileReady: true,
          openSeed: null,
          activeSession: activeFocusSession,
        },
      });
    }
    if (path === '/focus-sessions' && method === 'POST') {
      const body = req.postDataJSON() as { intention?: string; durationMinutes?: number };
      const nowMs = Date.now();
      const durMins = body.durationMinutes ?? 25;
      activeFocusSession = {
        id: FOCUS_SESSION_ID,
        kind: 'solo',
        status: 'active',
        startedAt: new Date(nowMs).toISOString(),
        endsAt: new Date(nowMs + durMins * 60_000).toISOString(),
        serverNow: new Date(nowMs).toISOString(),
        intention: body.intention ?? 'Phiên tập trung E2E',
        participants: [
          {
            accountId: ACCOUNT_ID,
            displayName: 'Minh Anh',
            presence: 'active',
            joinedAt: new Date(nowMs).toISOString(),
            checkedOutAt: null,
          },
        ],
      };
      return route.fulfill({ json: { session: activeFocusSession } });
    }
    if (path === `/focus-sessions/${FOCUS_SESSION_ID}` && method === 'GET') {
      return route.fulfill({ json: { session: activeFocusSession } });
    }
    if (path === '/me/planner') return route.fulfill({ json: { items: [] } });
    if (path === '/me/schedule-blocks') return route.fulfill({ json: { blocks: [] } });
    if (path === '/me/habits' && method === 'GET') {
      return route.fulfill({ json: { habits: demoHabits() } });
    }
    if (path.match(/^\/me\/habits\/[^/]+\/logs$/) && method === 'PUT') {
      habitToggleCount += 1;
      const body = req.postDataJSON() as { logDate: string; completed: boolean };
      if (body.completed && !habit1Dates.includes(body.logDate)) {
        habit1Dates.push(body.logDate);
      } else if (!body.completed) {
        const idx = habit1Dates.indexOf(body.logDate);
        if (idx >= 0) habit1Dates.splice(idx, 1);
      }
      return route.fulfill({
        json: {
          log: {
            id: '00000000-0000-4000-8000-000000000599',
            habitId: '00000000-0000-4000-8000-000000000501',
            logDate: body.logDate,
            completed: body.completed,
            note: null,
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        },
      });
    }
    if (path === '/me/habits/slots' || path === '/me/habit-slots') return route.fulfill({ json: { slots: [] } });
    if (path === '/me/projects') {
      return route.fulfill({ json: { projects: seeded ? demoProjects : [] } });
    }
    if (path === '/me/tasks') {
      const pid = url.searchParams.get('projectId');
      const filtered = seeded ? (pid ? demoTasks.filter(t => t.projectId === pid) : demoTasks) : [];
      return route.fulfill({ json: { tasks: filtered } });
    }
    if (path === '/me/rag/documents') return route.fulfill({ json: { documents: [] } });
    if (path === '/me/rag/threads') {
      return route.fulfill({
        json: {
          threads: hasChatThread
            ? [
                {
                  id: CHAT_THREAD_ID,
                  title: (lastChatPrompt || 'Hội thoại mới').slice(0, 60),
                  createdAt: '2026-12-17T08:00:00.000Z',
                  updatedAt: '2026-12-17T08:00:01.000Z',
                },
              ]
            : [],
        },
      });
    }
    if (path === `/me/rag/threads/${CHAT_THREAD_ID}` && method === 'GET') {
      return route.fulfill({
        json: {
          thread: {
            id: CHAT_THREAD_ID,
            title: (lastChatPrompt || 'Hội thoại mới').slice(0, 60),
            createdAt: '2026-12-17T08:00:00.000Z',
            updatedAt: '2026-12-17T08:00:01.000Z',
          },
          messages: hasChatThread
            ? [
                {
                  id: '00000000-0000-4000-8000-000000000772',
                  threadId: CHAT_THREAD_ID,
                  role: 'user',
                  content: lastChatPrompt,
                  citations: [],
                  suggestedActions: [],
                  createdAt: '2026-12-17T08:00:00.000Z',
                },
                {
                  id: '00000000-0000-4000-8000-000000000773',
                  threadId: CHAT_THREAD_ID,
                  role: 'assistant',
                  content: 'Chào bạn! Pomodoro là nhịp tập trung 25 phút xen kẽ 5 phút nghỉ để giữ đầu óc tỉnh táo mà không kiệt sức.',
                  citations: [],
                  suggestedActions: [],
                  createdAt: '2026-12-17T08:00:01.000Z',
                },
              ]
            : [],
        },
      });
    }
    if (path === '/me/rag/chat/stream' && method === 'POST') {
      const reqBody = JSON.parse(req.postData() ?? '{}') as { message?: string };
      hasChatThread = true;
      lastChatPrompt = reqBody.message ?? '';
      const replyText =
        'Chào bạn! Pomodoro là nhịp tập trung 25 phút xen kẽ 5 phút nghỉ để giữ đầu óc tỉnh táo mà không kiệt sức.';
      const threadId = CHAT_THREAD_ID;
      const donePayload = {
        type: 'done',
        thread: {
          id: threadId,
          title: (reqBody.message ?? 'Hội thoại mới').slice(0, 60),
          createdAt: '2026-12-17T08:00:00.000Z',
          updatedAt: '2026-12-17T08:00:01.000Z',
        },
        userMessage: {
          id: '00000000-0000-4000-8000-000000000772',
          threadId,
          role: 'user',
          content: reqBody.message ?? '',
          citations: [],
          suggestedActions: [],
          createdAt: '2026-12-17T08:00:00.000Z',
        },
        assistantMessage: {
          id: '00000000-0000-4000-8000-000000000773',
          threadId,
          role: 'assistant',
          content: replyText,
          citations: [],
          suggestedActions: [],
          createdAt: '2026-12-17T08:00:01.000Z',
        },
        citations: [],
      };
      const chatSse =
        `event: delta\ndata: ${JSON.stringify({ type: 'delta', text: 'Chào bạn! Pomodoro là nhịp tập trung ' })}\n\n` +
        `event: delta\ndata: ${JSON.stringify({ type: 'delta', text: '25 phút xen kẽ 5 phút nghỉ để giữ đầu óc tỉnh táo mà không kiệt sức.' })}\n\n` +
        `event: done\ndata: ${JSON.stringify(donePayload)}\n\n`;
      return route.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', body: chatSse });
    }
    if (path.startsWith('/me/rag/threads/') && method === 'DELETE') {
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/me/pomodoro-telemetry' || path === '/me/telemetry') {
      return route.fulfill({ json: { telemetry: demoTelemetry } });
    }
    if (path === '/me/study-steps') return route.fulfill({ json: { steps: [], todayCount: 0 } });
    if (path === '/me/study-dashboard' || path === '/dashboard') {
      return route.fulfill({ json: { steps: [], summary: { totalSteps: 0, streakDays: 0 } } });
    }

    if (path === '/me/pilot/demo-seed' && method === 'POST') {
      seeded = true;
      return route.fulfill({
        json: {
          result: {
            alreadySeeded: false,
            projectId: DEMO_PROJECT_ID,
            projectTitle: 'Phát triển sản phẩm Q1',
            createdTasks: 10,
            createdRagDocuments: 2,
            createdHabits: 2,
            createdTelemetrySessions: 12,
          },
        },
      });
    }
    if (path === '/me/agent/changesets') {
      return route.fulfill({ json: { changesets: hasChangeSet ? [makeChangeSet()] : [] } });
    }
    if (path === '/me/agent/plan/stream' && method === 'POST') {
      hasChangeSet = true;
      changeSetStatus = 'pending';
      const sseFrames =
        traceEvents.map(ev => `data: ${JSON.stringify({ type: 'trace', event: ev })}\n\n`).join('') +
        `data: ${JSON.stringify({ type: 'changeset', changeset: makeChangeSet() })}\n\n`;
      return route.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', body: sseFrames });
    }
    if (path === `/me/agent/changesets/${CHANGESET_ID}/approve` && method === 'POST') {
      changeSetStatus = 'applied';
      return route.fulfill({ json: { changeset: makeChangeSet() } });
    }
    if (path === `/me/agent/changesets/${CHANGESET_ID}/undo` && method === 'POST') {
      changeSetStatus = 'undone';
      return route.fulfill({ json: { changeset: makeChangeSet() } });
    }
    if (path === '/me/pilot/summary') {
      return route.fulfill({
        json: {
          telemetry: {
            totalChangeSets: hasChangeSet ? 1 : 0,
            appliedChangeSets: hasChangeSet ? 1 : 0,
            undoneChangeSets: changeSetStatus === 'undone' ? 1 : 0,
            planAcceptanceRatePct: hasChangeSet ? 100 : 0,
            undoRatePct: changeSetStatus === 'undone' ? 100 : 0,
            completedPomodoros: seeded ? 10 : 0,
            meanInterruptionCount: 0.67,
          },
          evaluation: savedEvaluation,
        },
      });
    }
    if (path === '/me/pilot/evaluation' && method === 'POST') {
      savedEvaluation = {
        id: '00000000-0000-4000-8000-000000000801',
        participantCode: 'P-E2E00001',
        role: 'student',
        susAnswers: [4, 2, 4, 2, 5, 2, 4, 2, 4, 2],
        susScore: 77.5,
        nasaTlx: { mentalDemand: 30, physicalDemand: 10, temporalDemand: 25, performance: 20, effort: 30, frustration: 15 },
        tlxWorkloadScore: 21.67,
        perceivedTimeSavedMinutes: 35,
        feedbackNote: null,
        telemetry: {
          totalChangeSets: 1,
          appliedChangeSets: 1,
          undoneChangeSets: 1,
          planAcceptanceRatePct: 100,
          undoRatePct: 100,
          completedPomodoros: 10,
          meanInterruptionCount: 0.67,
        },
        createdAt: '2026-12-10T08:05:00.000Z',
        updatedAt: '2026-12-10T08:05:00.000Z',
      };
      return route.fulfill({ json: { evaluation: savedEvaluation } });
    }
    return route.fulfill({ json: {} });
  });

  // 0. Hôm nay (Open Notebook Spread full-width, Morning Briefing card, zero sidebar/topbar clutter, Axe WCAG AA)
  await page.goto('/#return');
  await expect(page.getByRole('heading', { level: 1, name: 'Hôm nay' })).toBeVisible();
  await expect(page.locator('#main-content')).not.toContainText(/Âm thanh nền/i);
  const briefingCard = page.getByRole('region', { name: 'Bản tin đầu ngày từ Marten' });
  await expect(briefingCard).toBeVisible();
  await expect(briefingCard.getByRole('button', { name: 'Chèn việc gấp 30p' })).toBeVisible();
  await expect(briefingCard.getByRole('button', { name: 'Giảm tải buổi chiều' })).toBeVisible();
  const returnA11y = await new AxeBuilder({ page }).analyze();
  expect(returnA11y.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);

  // 1. Stealth workspace initializer -> redirects to Botanical Notepad Sổ dự án
  await page.goto('/#workspace-init');
  await expect(page.getByRole('button', { name: 'Khởi tạo dữ liệu làm việc' })).toBeVisible();
  await page.getByRole('button', { name: 'Khởi tạo dữ liệu làm việc' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Sổ dự án' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Phát triển sản phẩm Q1' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Nghiên cứu & Báo cáo kỹ thuật' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Học chuyên sâu Kiến trúc hệ thống' })).toBeVisible();
  await expect(page.getByText('Chốt phạm vi tính năng & kiến trúc dữ liệu').first()).toBeVisible();

  // Verify zero thesis/demo text leakage on Sổ dự án and verify Notepad folder tab switching
  await expect(page.locator('#main-content')).not.toContainText(/Khóa luận/i);
  await page.getByRole('tab', { name: 'Nghiên cứu & Báo cáo kỹ thuật' }).click();
  await expect(page.getByText('Tổng hợp số liệu đo lường tuần qua').first()).toBeVisible();

  // Accessibility check on Sổ dự án + Right Side-Drawer Task Inspector
  const projectsA11y = await new AxeBuilder({ page }).analyze();
  expect(projectsA11y.violations).toEqual([]);
  await page.getByRole('button', { name: 'Tổng hợp số liệu đo lường tuần qua', exact: true }).first().click();
  const taskSheet = page.getByRole('dialog', { name: 'Tổng hợp số liệu đo lường tuần qua' });
  await expect(taskSheet).toBeVisible();
  const sheetA11y = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(sheetA11y.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(taskSheet).toHaveCount(0);

  // 2. Lịch ngày (24h Google Calendar, Hôm nay quick nav + Nhắn Marten + Side Copilot Drawer Hỏi Marten)
  await page.goto('/#planner');
  await expect(page.getByText('00:00', { exact: true })).toBeAttached();
  await expect(page.getByText('23:00', { exact: true })).toBeAttached();
  await expect(page.locator('#main-content').getByRole('button', { name: 'Hôm nay', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Thêm khối lịch' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Sắp xếp lại lịch/ })).toBeVisible();
  const nhMartenBtn = page.getByRole('button', { name: 'Nhắn Marten' });
  await expect(nhMartenBtn).toBeVisible();
  await nhMartenBtn.click();
  await expect(page.getByText('Điều phối nhanh với Marten')).toBeVisible();
  await page.keyboard.press('Escape');

  const askMartenTrigger = page.getByRole('button', { name: 'Hỏi Marten' });
  await expect(askMartenTrigger).toBeVisible();
  await askMartenTrigger.click();
  const copilotDialog = page.getByRole('dialog', { name: 'Hỏi Marten' });
  await expect(copilotDialog).toBeVisible();
  const copilotA11y = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(copilotA11y.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(copilotDialog).toHaveCount(0);

  // 3. Trợ lý Marten (Unified ChatGPT/Gemini conversation + inline 3-block Schedule Proposal)
  await page.goto('/#assistant');
  await expect(page.getByRole('group', { name: 'Gợi ý nhanh cho Marten' })).toBeVisible();
  await expect(page.getByText(/Trợ lý AI · Tự lọc thông tin nhạy cảm/)).toBeVisible();

  const chatBox = page.getByLabel('Nhắn gì đó cho Marten');
  await chatBox.fill('Giải thích ngắn gọn kỹ thuật Pomodoro giúp mình');
  await chatBox.press('Enter');
  await expect(page.getByText(/Pomodoro là nhịp tập trung 25 phút xen kẽ 5 phút nghỉ/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo lại' })).toBeVisible();

  // Verify clicking Chat mới cleanly returns to welcome screen without snapping back
  await page.getByRole('button', { name: 'Chat mới' }).click();
  await expect(page.getByRole('heading', { name: 'Chào bạn, hôm nay mình có thể giúp gì?' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Gợi ý nhanh cho Marten' })).toBeVisible();

  await chatBox.fill('Tách bước và xếp lịch sáng nay giúp mình');
  await page.getByRole('button', { name: 'Gửi tin nhắn cho Marten' }).click();
  const proposalArticle = page.getByRole('article', { name: 'Đề xuất lịch mới' });
  await expect(proposalArticle.getByText('01 · Chẩn đoán & Tóm tắt')).toBeVisible();
  await expect(proposalArticle.getByText('02 · Phương án lịch đề xuất')).toBeVisible();
  await expect(proposalArticle.getByText('03 · Duyệt 1 chạm & Hoàn tác')).toBeVisible();
  await expect(proposalArticle.getByText('Giờ tập trung cao')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Áp dụng ngay' })).toBeVisible();
  await page.getByRole('button', { name: 'Áp dụng ngay' }).click();
  const undoBtn = page.getByRole('article', { name: 'Đề xuất lịch mới' }).getByRole('button', { name: 'Hoàn tác' });
  await expect(undoBtn).toBeVisible();
  await undoBtn.click();
  const toastMessage = page.locator('.toast-viewport').getByText('Đã hoàn tác về lịch trước đó.');
  await expect(toastMessage).toBeVisible();
  const toastA11y = await new AxeBuilder({ page }).analyze();
  expect(toastA11y.violations).toEqual([]);
  await page.locator('.toast-viewport').getByRole('button', { name: 'Đóng thông báo' }).last().click();
  await expect(toastMessage).toHaveCount(0);

  // 4. Nhìn lại (clean 2 sub-tabs + Focus Intensity Heatmap + Floating Tooltip, ZERO Pilot leakage)
  await page.goto('/#dashboard');
  await expect(page.getByRole('tab', { name: 'Nhịp tập trung & Ước lượng' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Nhật ký phiên' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Cường độ tập trung theo ngày' })).toBeVisible();
  await page.getByRole('button', { name: '6 tháng' }).click();
  await expect(page.getByRole('button', { name: '6 tháng' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Gửi đánh giá Pilot' })).toHaveCount(0);

  // Verify floating heatmap tooltip appears on hover
  await page.locator('.heatmap-cell').last().hover();
  await expect(page.locator('.heatmap-floating-tooltip')).toBeVisible();

  // Verify sortable shadcn Table column toggles sorting direction on #dashboard (inline toggle)
  await page.getByRole('button', { name: /Xem bảng số liệu theo nhóm việc/ }).click();
  const catSortButton = page.getByRole('button', { name: 'Nhóm việc', exact: true });
  await expect(catSortButton).toBeVisible();
  const catHeader = catSortButton.locator('xpath=ancestor::th[1]');
  const initialSort = await catHeader.getAttribute('aria-sort');
  await catSortButton.click();
  await expect(catHeader).not.toHaveAttribute('aria-sort', initialSort ?? '');

  const dashboardA11y = await new AxeBuilder({ page }).analyze();
  expect(dashboardA11y.violations).toEqual([]);

  // 4b. Power-User Shell: Collapsible 52px Sidebar Rail, Unified UserMenuPopover & Command Palette (Ctrl+K)
  const collapseBtn = page.getByRole('button', { name: 'Thu gọn thanh bên' });
  await expect(collapseBtn).toBeVisible();
  await collapseBtn.click();
  await expect(page.locator('.forest-shell')).toHaveClass(/is-sidebar-collapsed/);

  // Verify collapsed 52px rail controls are horizontally centered within <= 2px and UserMenuPopover opens to right
  const userRailTrigger = page.locator('aside').getByRole('button', { name: 'Tài khoản và giao diện' });
  const railControls = [
    page.getByRole('button', { name: 'Mở rộng thanh bên' }),
    page.getByRole('button', { name: 'Tìm nhanh (Ctrl+K)' }),
    page.locator('aside nav button').first(),
    userRailTrigger,
  ];
  const centers = await Promise.all(
    railControls.map(async loc => {
      await expect(loc).toBeVisible();
      const box = await loc.boundingBox();
      if (!box) throw new Error('Missing boundingBox for collapsed rail control');
      return box.x + box.width / 2;
    }),
  );
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThanOrEqual(2);

  const triggerBox = await userRailTrigger.boundingBox();
  if (!triggerBox) throw new Error('Missing boundingBox for UserMenuPopover trigger');
  await userRailTrigger.click();
  const userPopover = page.getByRole('dialog', { name: 'Menu tài khoản và giao diện' });
  await expect(userPopover).toBeVisible();
  const popoverBox = await userPopover.boundingBox();
  if (!popoverBox) throw new Error('Missing boundingBox for UserMenuPopover dialog');
  expect(popoverBox.x).toBeGreaterThanOrEqual(triggerBox.x + triggerBox.width - 2);
  const collapsedSidebarA11y = await new AxeBuilder({ page }).analyze();
  expect(collapsedSidebarA11y.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(userPopover).toHaveCount(0);

  await page.getByRole('button', { name: 'Mở rộng thanh bên' }).click();
  await expect(page.locator('.forest-shell')).not.toHaveClass(/is-sidebar-collapsed/);

  await page.keyboard.press('Control+k');
  const cmdDialog = page.getByRole('dialog', { name: 'Bảng lệnh nhanh' });
  await expect(cmdDialog).toBeVisible();
  await cmdDialog.getByLabel('Tìm lệnh nhanh').fill('thoi quen');
  await cmdDialog.getByRole('option', { name: /Thói quen/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Thói quen' })).toBeVisible();

  // Also test Escape closes Command Palette cleanly
  await page.keyboard.press('Control+k');
  await expect(cmdDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(cmdDialog).toHaveCount(0);

  // 4c. Orbital Focus Sanctuary & Floating Mini-Timer Pill
  await page.goto('/#return');
  await page.getByLabel('Bạn muốn hoàn thành việc gì ngay bây giờ?').fill('Hoàn thiện giao diện Editorial');
  await page.getByRole('button', { name: 'Bắt đầu tập trung' }).click();

  await expect(page.locator('.orbital-dial')).toBeVisible();
  await expect(page.locator('[data-stage]')).toHaveCount(1);
  await expect(page.getByRole('timer', { name: 'Thời gian còn lại' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ghi chú thoáng qua/ })).toBeVisible();
  await page.getByRole('button', { name: /\+1 Gián đoạn \(0\)/ }).click();
  await expect(page.getByRole('button', { name: /\+1 Gián đoạn \(1\)/ })).toBeVisible();

  const sanctuaryA11y = await new AxeBuilder({ page }).analyze();
  expect(sanctuaryA11y.violations).toEqual([]);

  // Navigate back while session stays active -> Mini-Timer Pill appears and passes Axe WCAG AA
  await page.getByRole('button', { name: 'Về không gian làm việc' }).click();
  const miniTimer = page.getByRole('complementary', { name: 'Phiên tập trung đang chạy' });
  await expect(miniTimer).toBeVisible();
  await expect(miniTimer).toContainText('Hoàn thiện giao diện Editorial');

  const miniTimerA11y = await new AxeBuilder({ page }).analyze();
  expect(miniTimerA11y.violations).toEqual([]);

  // 5. Thói quen (Habit Heatmap + single-habit interactive backfill + Radix Select + Axe WCAG AA)
  await page.goto('/#habits');
  await expect(page.getByRole('heading', { level: 2, name: 'Nhịp duy trì thói quen' })).toBeVisible();
  const habitFilter = page.getByRole('combobox', { name: 'Lọc thói quen trên bản đồ nhiệt' });
  await habitFilter.click();
  await expect(page.getByRole('option', { name: 'Chạy bộ buổi sáng' })).toBeVisible();
  await page.getByRole('option', { name: 'Chạy bộ buổi sáng' }).click();
  const [yY, yM, yD] = yesterdayStr.split('-');
  await page.getByRole('button', { name: new RegExp(`${yD}/${yM}/${yY}:`) }).click();
  await expect.poll(() => habitToggleCount).toBe(1);

  const habitsA11y = await new AxeBuilder({ page }).analyze();
  expect(habitsA11y.violations).toEqual([]);

  // 6. Stealth #survey route for Pilot SUS / NASA-TLX + Axe WCAG AA check
  await page.goto('/#survey');
  await expect(page.getByRole('button', { name: 'Gửi đánh giá Pilot' })).toBeVisible();
  await page.getByRole('button', { name: 'Gửi đánh giá Pilot' }).click();
  await expect(page.getByText(/Đã ghi nhận đánh giá Pilot \(P-E2E00001\): SUS 77\.5\/100/)).toBeVisible();

  const surveyA11y = await new AxeBuilder({ page }).analyze();
  expect(surveyA11y.violations).toEqual([]);
});
