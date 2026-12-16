import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AgentChangeSet } from '@pyneath/contracts';
import { AgentStudioPanel } from './AgentStudioPanel';

const sampleChangeSet: AgentChangeSet = {
  id: '00000000-0000-4000-8000-000000000701',
  projectId: null,
  userPrompt: 'Phân rã tài liệu và xếp lịch CP-SAT',
  status: 'pending',
  plan: {
    summaryMarkdown: '### Kế hoạch Tuần 4\n- Xếp lịch hợp lệ.',
    tasksToUpsert: [
      {
        tempId: 't1',
        existingTaskId: null,
        projectId: '00000000-0000-4000-8000-000000000010',
        title: 'Đọc đặc tả hệ thống',
        description: null,
        category: 'reading',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        calibratedMinutes: 35,
        priority: 'high',
        deadline: null,
        dependsOnTempIds: [],
      },
    ],
    scheduleBlocksToReplace: [
      {
        taskTempId: 't1',
        existingTaskId: null,
        title: 'Đọc đặc tả hệ thống',
        startAt: '2026-12-10T08:00:00.000Z',
        endAt: '2026-12-10T08:35:00.000Z',
        rationale: 'Giờ năng lượng cao',
      },
    ],
    pomodoroAdvice: {
      recommendedWorkMinutes: 35,
      recommendedBreakMinutes: 5,
      note: 'Tập trung ổn định',
    },
    criticPassed: true,
    criticViolationsFixed: 0,
  },
  trace: [
    {
      node: 'supervisor',
      status: 'completed',
      summary: 'Phân tuyến xong',
      loopIteration: 1,
      durationMs: 2,
      timestamp: '2026-12-10T08:00:00.000Z',
    },
    {
      node: 'critic_verifier',
      status: 'completed',
      summary: '0 vi phạm DAG/NoOverlap',
      loopIteration: 1,
      durationMs: 4,
      timestamp: '2026-12-10T08:00:01.000Z',
    },
  ],
  createdAt: '2026-12-10T08:00:01.000Z',
  updatedAt: '2026-12-10T08:00:01.000Z',
};

describe('AgentStudioPanel', () => {
  it('renders 6-node Execution Trace stepper and 1-tap Approve button for pending ChangeSets', () => {
    const html = renderToStaticMarkup(
      <AgentStudioPanel
        projectId={null}
        horizonStart="2026-12-10T08:00:00.000Z"
        horizonEnd="2026-12-10T22:00:00.000Z"
        onNotice={() => {}}
        initialChangeSets={[sampleChangeSet]}
      />,
    );
    expect(html).toContain('1. Đọc ngữ cảnh hôm nay');
    expect(html).toContain('6. Kiểm tra không trùng thói quen');
    expect(html).toContain('Phân tuyến xong');
    expect(html).toContain('0 vi phạm DAG/NoOverlap');
    expect(html).toContain('01 · Chẩn đoán &amp; Tóm tắt');
    expect(html).toContain('02 · Phương án lịch đề xuất');
    expect(html).toContain('03 · Duyệt 1 chạm &amp; Hoàn tác');
    expect(html).toContain('Giờ năng lượng cao');
    expect(html).toContain('theo tốc độ thật');
    expect(html).toContain('Trợ lý AI · Tự lọc thông tin nhạy cảm');
    expect(html).toContain('Áp dụng ngay');
    expect(html).toContain('Kế hoạch Tuần 4');
  });

  it('renders natural-language quick chips in empty state', () => {
    const html = renderToStaticMarkup(
      <AgentStudioPanel
        projectId={null}
        horizonStart="2026-12-10T08:00:00.000Z"
        horizonEnd="2026-12-10T22:00:00.000Z"
        onNotice={() => {}}
        initialChangeSets={[]}
      />,
    );
    expect(html).toContain('Gợi ý nhanh cho Marten');
    expect(html).toContain('Chèn việc gấp 30p');
    expect(html).toContain('Giảm tải buổi chiều');
  });

  it('switches CTA cleanly to Undo when ChangeSet is already applied', () => {
    const applied: AgentChangeSet = { ...sampleChangeSet, status: 'applied' };
    const html = renderToStaticMarkup(
      <AgentStudioPanel
        projectId={null}
        horizonStart="2026-12-10T08:00:00.000Z"
        horizonEnd="2026-12-10T22:00:00.000Z"
        onNotice={() => {}}
        initialChangeSets={[applied]}
      />,
    );
    expect(html).toContain('Hoàn tác');
    expect(html).not.toContain('Áp dụng ngay');
  });
});
