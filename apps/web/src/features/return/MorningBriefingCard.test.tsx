import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MorningBriefingCard, computeMorningBriefing } from './MorningBriefingCard';

describe('MorningBriefingCard', () => {
  it('computes peak hour window, protected habits, and overdue count accurately', () => {
    const now = Date.now();
    const pastIso = new Date(now - 3_600_000).toISOString();
    const pastStartIso = new Date(now - 5_400_000).toISOString();
    const localFourteen = new Date();
    localFourteen.setHours(14, 15, 0, 0);

    const summary = computeMorningBriefing({
      nowMs: now,
      blocks: [
        {
          id: '00000000-0000-4000-8000-000000000001',
          taskId: null,
          title: 'Khối sáng bị trễ',
          startAt: pastStartIso,
          endAt: pastIso,
          source: 'manual',
          locked: false,
          createdAt: pastStartIso,
          updatedAt: pastStartIso,
        },
      ],
      tasks: [
        {
          id: '00000000-0000-4000-8000-000000000002',
          projectId: '00000000-0000-4000-8000-000000000010',
          title: 'Hoàn thiện báo cáo',
          description: null,
          category: 'writing',
          cognitiveLoad: 2,
          estimatedMinutes: 30,
          calibratedMinutes: 35,
          priority: 'high',
          status: 'todo',
          deadline: null,
          dependsOnTaskIds: [],
          createdAt: pastStartIso,
          updatedAt: pastStartIso,
        },
      ],
      habits: [],
      habitSlots: [
        {
          id: '00000000-0000-4000-8000-000000000003',
          habitId: '00000000-0000-4000-8000-000000000004',
          preferredStartTime: '07:00',
          durationMinutes: 30,
          rigidity: 'hard',
          daysOfWeek: [1, 2, 3, 4, 5],
          updatedAt: pastStartIso,
        },
      ],
      telemetry: [
        {
          id: '00000000-0000-4000-8000-000000000005',
          sessionId: null,
          taskId: null,
          category: 'deep_work',
          plannedMinutes: 50,
          actualFocusSeconds: 3000,
          interruptionCount: 0,
          completed: true,
          startedAt: localFourteen.toISOString(),
          handoverNote: null,
          recordedAt: localFourteen.toISOString(),
        },
      ],
    });

    expect(summary.peakWindowLabel).toBe('14:00–16:00');
    expect(summary.protectedHabitCount).toBe(1);
    expect(summary.overdueCount).toBe(1);
    expect(summary.isOverloaded).toBe(true);
  });

  it('renders digest and 3 quick Marten actions without technical jargon', () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const yesterdayEnd = new Date(Date.now() - 84_600_000).toISOString();
    const html = renderToStaticMarkup(
      <MorningBriefingCard
        todayIso="2026-12-16"
        blocks={[
          {
            id: '00000000-0000-4000-8000-000000000001',
            taskId: null,
            title: 'Khối đã trễ',
            startAt: yesterday,
            endAt: yesterdayEnd,
            source: 'cpsat',
            locked: false,
            createdAt: yesterday,
            updatedAt: yesterday,
          },
        ]}
        tasks={[]}
        habits={[]}
        habitSlots={[
          {
            id: '00000000-0000-4000-8000-000000000003',
            habitId: '00000000-0000-4000-8000-000000000004',
            preferredStartTime: '07:00',
            durationMinutes: 30,
            rigidity: 'hard',
            daysOfWeek: [1, 2, 3, 4, 5],
            updatedAt: yesterday,
          },
        ]}
        telemetry={[]}
        onQuickPrompt={() => {}}
      />,
    );

    expect(html).toContain('Bản tin đầu ngày · Trợ lý Marten');
    expect(html).toContain('1 khối trễ giờ');
    expect(html).toContain('1 thói quen cố định');
    expect(html).toContain('Xếp lại lịch trễ');
    expect(html).toContain('Chèn việc gấp 30p');
    expect(html).toContain('Giảm tải buổi chiều');
    expect(html).toContain('aria-label="Ẩn hôm nay · bản tin đầu ngày"');
    expect(html).not.toMatch(/CP-SAT|OR-Tools|Empirical Bayes|Telemetry|RAG|DAG/i);
  });
});
