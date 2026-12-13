import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';
const DEMO_PROJECT_ID = '00000000-0000-4000-8000-000000000101';
const CHANGESET_ID = '00000000-0000-4000-8000-000000000701';

const traceEvents = [
  { node: 'supervisor', status: 'completed', summary: 'Định tuyến phân rã RAG + CP-SAT', loopIteration: 1, durationMs: 4, timestamp: '2026-12-10T08:00:00.000Z' },
  { node: 'rag_decomposer', status: 'completed', summary: 'Trích xuất 2 nút Task DAG', loopIteration: 1, durationMs: 12, timestamp: '2026-12-10T08:00:01.000Z' },
  { node: 'bayesian_calibrator', status: 'completed', summary: 'Hiệu chỉnh x1.28', loopIteration: 1, durationMs: 3, timestamp: '2026-12-10T08:00:02.000Z' },
  { node: 'cpsat_optimizer', status: 'completed', summary: 'Tối ưu 2 khối lịch không chồng lấn', loopIteration: 1, durationMs: 18, timestamp: '2026-12-10T08:00:03.000Z' },
  { node: 'habit_focus_coach', status: 'completed', summary: 'Đề xuất Pomodoro 35/5p', loopIteration: 1, durationMs: 2, timestamp: '2026-12-10T08:00:04.000Z' },
  { node: 'critic_verifier', status: 'completed', summary: '0 vi phạm DAG/NoOverlap', loopIteration: 1, durationMs: 2, timestamp: '2026-12-10T08:00:05.000Z' },
];

test('supports 1-click demo seed, Multi-Agent SSE trace Approve/Undo, Pilot SUS/NASA-TLX, and passes Axe WCAG checks', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'Primary desktop workspace E2E suite');

  let seeded = false;
  let changeSetStatus: 'pending' | 'applied' | 'undone' = 'pending';
  let hasChangeSet = false;
  let savedEvaluation: Record<string, unknown> | null = null;

  const demoProject = {
    id: DEMO_PROJECT_ID,
    title: 'Khóa luận Hệ đa tác tử Neuro-Symbolic',
    goal: 'Phân rã DAG, hiệu chỉnh Bayes và xếp lịch CP-SAT',
    deadline: '2026-12-24T08:00:00.000Z',
    status: 'active',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  const demoTasks = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      projectId: DEMO_PROJECT_ID,
      title: 'Tổng hợp tài liệu nền (LangGraph, RRF, CP-SAT)',
      description: 'Đọc đề cương',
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
      projectId: DEMO_PROJECT_ID,
      title: 'Cài đặt Empirical Bayes Calibrator & E(h)',
      description: 'Shrinkage time estimator',
      category: 'coding',
      cognitiveLoad: 3,
      estimatedMinutes: 45,
      calibratedMinutes: 58,
      priority: 'high',
      status: 'todo',
      deadline: '2026-12-24T08:00:00.000Z',
      dependsOnTaskIds: ['00000000-0000-4000-8000-000000000201'],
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
      summaryMarkdown: '### Kế hoạch đề xuất\n- Giữ thói quen cứng và xếp 1 khối Deep Work.',
      tasksToUpsert: [
        {
          tempId: 't-e2e-1',
          existingTaskId: null,
          projectId: DEMO_PROJECT_ID,
          title: 'Kiểm thử luồng CP-SAT đầu cuối',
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
          title: 'Kiểm thử luồng CP-SAT đầu cuối',
          startAt: '2026-12-10T08:00:00.000Z',
          endAt: '2026-12-10T08:35:00.000Z',
          rationale: 'Đỉnh năng lượng E(h)',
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
        json: { authenticated: true, account: { id: ACCOUNT_ID, email: 'pilot@example.test' }, csrfToken: 'a'.repeat(64) },
      });
    }
    if (path === '/profile' || path === '/me/profile') {
      return route.fulfill({ json: { profile: { displayName: 'Sinh viên Pilot', timezone: 'Asia/Ho_Chi_Minh' } } });
    }
    if (path === '/preferences' || path === '/me/preferences') {
      return route.fulfill({ json: { preferences: { focusPreset: null } } });
    }
    if (path === '/me/planner') return route.fulfill({ json: { items: [] } });
    if (path === '/me/schedule-blocks') return route.fulfill({ json: { blocks: [] } });
    if (path === '/me/habits/slots') return route.fulfill({ json: { slots: [] } });
    if (path === '/me/projects') {
      return route.fulfill({ json: { projects: seeded ? [demoProject] : [] } });
    }
    if (path === '/me/tasks') {
      return route.fulfill({ json: { tasks: seeded ? demoTasks : [] } });
    }
    if (path === '/me/rag/documents') return route.fulfill({ json: { documents: [] } });
    if (path === '/me/rag/threads') return route.fulfill({ json: { threads: [] } });
    if (path === '/me/pomodoro-telemetry' || path === '/me/telemetry') {
      return route.fulfill({ json: { telemetry: [] } });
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
            projectTitle: demoProject.title,
            createdTasks: 5,
            createdRagDocuments: 1,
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

  await page.goto('/#projects');
  await expect(page.getByRole('button', { name: 'Không gian nhóm' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cam kết phiên' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nạp dữ liệu mẫu Khóa luận' })).toBeVisible();
  await page.getByRole('button', { name: 'Nạp dữ liệu mẫu Khóa luận' }).click();
  await expect(page.getByText('Tổng hợp tài liệu nền (LangGraph, RRF, CP-SAT)').first()).toBeVisible();

  await page.goto('/#planner');
  await expect(page.getByRole('button', { name: /Re-plan khi trễ lịch/ })).toBeVisible();

  await page.goto('/#assistant');
  await page.getByLabel('Mục tiêu hoặc yêu cầu lập kế hoạch cho Multi-Agent').fill('Tách bước và xếp lịch sáng nay giúp mình');
  await page.getByRole('button', { name: 'Chạy Multi-Agent (SSE)' }).click();
  await expect(page.getByRole('button', { name: 'Approve 1 chạm' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve 1 chạm' }).click();
  await expect(page.getByRole('button', { name: 'Undo 1 chạm' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo 1 chạm' }).click();
  await expect(page.getByText('Đã hoàn tác ChangeSet về trạng thái trước khi duyệt.')).toBeVisible();

  await page.goto('/#dashboard');
  await expect(page.getByRole('button', { name: 'Gửi đánh giá Pilot' })).toBeVisible();
  await page.getByRole('button', { name: 'Gửi đánh giá Pilot' }).click();
  await expect(page.getByText(/Đã ghi nhận đánh giá Pilot \(P-E2E00001\): SUS 77\.5\/100/)).toBeVisible();

  const a11y = await new AxeBuilder({ page }).analyze();
  expect(a11y.violations).toEqual([]);
});
