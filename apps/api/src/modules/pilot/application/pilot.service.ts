import { createHash } from 'node:crypto';
import {
  computeRawTlxScore,
  computeSusScore,
  type AnonymizedPilotExportRow,
  type DemoSeedResult,
  type PilotEvaluation,
  type PilotTelemetrySummary,
  type SubmitPilotEvaluation,
} from '@pyneath/contracts';
import type { AgentGatewayAccess } from '../../agent-gateway/public-api';
import type { HabitsAccess } from '../../habits/public-api';
import type { ProjectsAccess } from '../../projects/public-api';
import type { RagAccess } from '../../rag/public-api';
import type { PilotAccess, PilotEvaluationRecord, PilotRepositoryPort } from './pilot.ports';

const PRIMARY_PROJECT_TITLE = 'Phát triển sản phẩm Q1';

const PRIMARY_RAG_CONTENT = [
  'Đặc tả phát hành Q1: Hoàn thiện luồng quản lý công việc, bộ lọc ưu tiên và đồng bộ lịch làm việc cá nhân.',
  'Mục tiêu hiệu năng: Độ trễ API trung vị < 80ms, tự động lưu bản nháp khi mất kết nối tạm thời.',
  'Danh sách kiểm tra trước phát hành: rà soát kiểm thử tích hợp, tối ưu kích thước bundle và viết tài liệu hướng dẫn người dùng.',
  'Tổng hợp phản hồi thử nghiệm: người dùng cần tách rõ việc phụ thuộc và giữ khung giờ nghỉ ngơi cố định trong ngày.',
].join('\n');

const SECOND_PROJECT_RAG_CONTENT = [
  'Ghi chú đo đạc hiệu năng quý hiện tại: truy vấn danh sách lớn giảm 42% thời gian phản hồi sau khi đánh chỉ mục tổ hợp.',
  'Các điểm cần rà soát tiếp: phân trang danh sách công việc dài, nén tài liệu tải lên và trực quan hóa biểu đồ tuần.',
].join('\n');

const DEMO_TELEMETRY_SAMPLES = [
  { dayOffset: 68, hourUtc: 2, category: 'reading' as const, planned: 30, actualMin: 35, interruptions: 0, completed: true },
  { dayOffset: 64, hourUtc: 3, category: 'coding' as const, planned: 45, actualMin: 60, interruptions: 1, completed: true },
  { dayOffset: 61, hourUtc: 8, category: 'deep_work' as const, planned: 50, actualMin: 62, interruptions: 0, completed: true },
  { dayOffset: 56, hourUtc: 2, category: 'writing' as const, planned: 30, actualMin: 36, interruptions: 0, completed: true },
  { dayOffset: 52, hourUtc: 3, category: 'coding' as const, planned: 45, actualMin: 58, interruptions: 1, completed: true },
  { dayOffset: 48, hourUtc: 9, category: 'deep_work' as const, planned: 60, actualMin: 72, interruptions: 1, completed: true },
  { dayOffset: 44, hourUtc: 2, category: 'reading' as const, planned: 25, actualMin: 28, interruptions: 0, completed: true },
  { dayOffset: 39, hourUtc: 3, category: 'coding' as const, planned: 45, actualMin: 55, interruptions: 0, completed: true },
  { dayOffset: 35, hourUtc: 8, category: 'deep_work' as const, planned: 50, actualMin: 65, interruptions: 1, completed: true },
  { dayOffset: 31, hourUtc: 14, category: 'writing' as const, planned: 30, actualMin: 20, interruptions: 2, completed: false },
  { dayOffset: 27, hourUtc: 2, category: 'admin' as const, planned: 25, actualMin: 25, interruptions: 0, completed: true },
  { dayOffset: 23, hourUtc: 3, category: 'coding' as const, planned: 45, actualMin: 59, interruptions: 1, completed: true },
  { dayOffset: 19, hourUtc: 7, category: 'reading' as const, planned: 30, actualMin: 34, interruptions: 0, completed: true },
  { dayOffset: 15, hourUtc: 2, category: 'deep_work' as const, planned: 50, actualMin: 66, interruptions: 0, completed: true },
  { dayOffset: 12, hourUtc: 3, category: 'coding' as const, planned: 40, actualMin: 52, interruptions: 1, completed: true },
  { dayOffset: 9, hourUtc: 8, category: 'writing' as const, planned: 35, actualMin: 41, interruptions: 0, completed: true },
  { dayOffset: 6, hourUtc: 2, category: 'reading' as const, planned: 30, actualMin: 34, interruptions: 0, completed: true },
  { dayOffset: 6, hourUtc: 3, category: 'coding' as const, planned: 40, actualMin: 56, interruptions: 1, completed: true },
  { dayOffset: 5, hourUtc: 2, category: 'coding' as const, planned: 45, actualMin: 61, interruptions: 1, completed: true },
  { dayOffset: 5, hourUtc: 8, category: 'deep_work' as const, planned: 45, actualMin: 58, interruptions: 1, completed: true },
  { dayOffset: 4, hourUtc: 2, category: 'deep_work' as const, planned: 50, actualMin: 64, interruptions: 0, completed: true },
  { dayOffset: 4, hourUtc: 13, category: 'coding' as const, planned: 40, actualMin: 24, interruptions: 3, completed: false },
  { dayOffset: 3, hourUtc: 3, category: 'writing' as const, planned: 30, actualMin: 35, interruptions: 0, completed: true },
  { dayOffset: 3, hourUtc: 7, category: 'reading' as const, planned: 25, actualMin: 28, interruptions: 0, completed: true },
  { dayOffset: 2, hourUtc: 2, category: 'coding' as const, planned: 35, actualMin: 48, interruptions: 0, completed: true },
  { dayOffset: 2, hourUtc: 8, category: 'admin' as const, planned: 20, actualMin: 22, interruptions: 0, completed: true },
  { dayOffset: 1, hourUtc: 3, category: 'deep_work' as const, planned: 40, actualMin: 52, interruptions: 0, completed: true },
  { dayOffset: 1, hourUtc: 14, category: 'writing' as const, planned: 30, actualMin: 18, interruptions: 2, completed: false },
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toParticipantCode(accountId: string): string {
  const digest = createHash('sha256').update(`pyneath-pilot:${accountId}`).digest('hex');
  return `P-${digest.slice(0, 8).toUpperCase()}`;
}

function toDto(record: PilotEvaluationRecord): PilotEvaluation {
  return {
    id: record.id,
    participantCode: record.participantCode,
    role: record.role,
    susAnswers: record.susAnswers,
    susScore: record.susScore,
    nasaTlx: record.nasaTlx,
    tlxWorkloadScore: record.tlxWorkloadScore,
    perceivedTimeSavedMinutes: record.perceivedTimeSavedMinutes,
    feedbackNote: record.feedbackNote,
    telemetry: record.telemetry,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export class PilotService implements PilotAccess {
  constructor(
    private readonly repository: PilotRepositoryPort,
    private readonly projects: ProjectsAccess,
    private readonly habits: HabitsAccess,
    private readonly rag: RagAccess,
    private readonly agentGateway: AgentGatewayAccess,
  ) {}

  async seedDemoWorkspace(accountId: string): Promise<DemoSeedResult> {
    const existingProjects = await this.projects.listProjects(accountId);
    const existingPrimary = existingProjects.find(p => p.title === PRIMARY_PROJECT_TITLE);
    if (existingPrimary) {
      return {
        alreadySeeded: true,
        projectId: existingPrimary.id,
        projectTitle: existingPrimary.title,
        createdTasks: 0,
        createdRagDocuments: 0,
        createdHabits: 0,
        createdTelemetrySessions: 0,
      };
    }

    const now = new Date();
    const deadline1 = new Date(now.getTime() + 14 * 86_400_000).toISOString();
    const deadline2 = new Date(now.getTime() + 10 * 86_400_000).toISOString();
    const deadline3 = new Date(now.getTime() + 21 * 86_400_000).toISOString();

    const project1 = await this.projects.createProject(accountId, {
      title: PRIMARY_PROJECT_TITLE,
      goal: 'Hoàn thiện luồng lõi, tối ưu hiệu năng và chuẩn bị bản phát hành Q1.',
      deadline: deadline1,
    });

    await this.rag.ingestNote(accountId, {
      projectId: project1.id,
      title: 'Tài liệu đặc tả sản phẩm Q1',
      content: PRIMARY_RAG_CONTENT,
    });

    const p1t1 = await this.projects.createTask(accountId, {
      projectId: project1.id,
      title: 'Chốt phạm vi tính năng & kiến trúc dữ liệu',
      description: 'Rà soát tài liệu đặc tả và thống nhất cấu trúc dữ liệu phát hành Q1.',
      category: 'reading',
      cognitiveLoad: 2,
      estimatedMinutes: 30,
      priority: 'high',
      deadline: deadline1,
      dependsOnTaskIds: [],
    });
    const p1t2 = await this.projects.createTask(accountId, {
      projectId: project1.id,
      title: 'Triển khai API quản lý dự án & lịch trình',
      description: 'Hoàn thiện các endpoint CRUD, lọc theo ngày và kiểm tra ràng buộc dữ liệu.',
      category: 'coding',
      cognitiveLoad: 3,
      estimatedMinutes: 45,
      priority: 'high',
      deadline: deadline1,
      dependsOnTaskIds: [p1t1.id],
    });
    const p1t3 = await this.projects.createTask(accountId, {
      projectId: project1.id,
      title: 'Tối ưu giao diện bảng công việc & tìm kiếm nhanh',
      description: 'Cải thiện khả năng tập trung, lọc thẻ và phản hồi thao tác người dùng.',
      category: 'coding',
      cognitiveLoad: 3,
      estimatedMinutes: 50,
      priority: 'high',
      deadline: deadline1,
      dependsOnTaskIds: [p1t1.id],
    });
    const p1t4 = await this.projects.createTask(accountId, {
      projectId: project1.id,
      title: 'Kiểm thử tích hợp & rà soát hiệu năng',
      description: 'Kiểm tra luồng đầu cuối từ tạo việc đến xếp lịch và tập trung.',
      category: 'deep_work',
      cognitiveLoad: 3,
      estimatedMinutes: 60,
      priority: 'medium',
      deadline: deadline1,
      dependsOnTaskIds: [p1t2.id, p1t3.id],
    });
    await this.projects.createTask(accountId, {
      projectId: project1.id,
      title: 'Viết tài liệu hướng dẫn & kế hoạch triển khai',
      description: 'Cập nhật ghi chú phát hành và checklist bàn giao.',
      category: 'writing',
      cognitiveLoad: 2,
      estimatedMinutes: 40,
      priority: 'medium',
      deadline: deadline1,
      dependsOnTaskIds: [p1t4.id],
    });

    const project2 = await this.projects.createProject(accountId, {
      title: 'Nghiên cứu & Báo cáo kỹ thuật',
      goal: 'Tổng hợp số liệu đo đạc hiệu năng và hoàn thiện báo cáo tuần.',
      deadline: deadline2,
    });

    await this.rag.ingestNote(accountId, {
      projectId: project2.id,
      title: 'Ghi chú đo đạc hiệu năng & kiến trúc',
      content: SECOND_PROJECT_RAG_CONTENT,
    });

    const p2t1 = await this.projects.createTask(accountId, {
      projectId: project2.id,
      title: 'Tổng hợp số liệu đo lường tuần qua',
      description: 'Thu thập nhật ký thời gian xử lý và tỉ lệ hoàn thành công việc.',
      category: 'reading',
      cognitiveLoad: 2,
      estimatedMinutes: 25,
      priority: 'high',
      deadline: deadline2,
      dependsOnTaskIds: [],
    });
    const p2t2 = await this.projects.createTask(accountId, {
      projectId: project2.id,
      title: 'Phân tích điểm nghẽn truy vấn & đề xuất tối ưu',
      description: 'Khoanh vùng truy vấn chậm và đánh giá phương án bộ nhớ đệm.',
      category: 'deep_work',
      cognitiveLoad: 3,
      estimatedMinutes: 45,
      priority: 'high',
      deadline: deadline2,
      dependsOnTaskIds: [p2t1.id],
    });
    await this.projects.createTask(accountId, {
      projectId: project2.id,
      title: 'Hoàn thiện báo cáo & biểu đồ trình bày',
      description: 'Soạn tóm tắt kết quả và biểu đồ trực quan cho cuộc họp tuần.',
      category: 'writing',
      cognitiveLoad: 2,
      estimatedMinutes: 35,
      priority: 'medium',
      deadline: deadline2,
      dependsOnTaskIds: [p2t2.id],
    });

    const project3 = await this.projects.createProject(accountId, {
      title: 'Học chuyên sâu Kiến trúc hệ thống',
      goal: 'Nắm vững mẫu thiết kế hệ thống phân tán và ghi chú áp dụng thực tế.',
      deadline: deadline3,
    });

    const p3t1 = await this.projects.createTask(accountId, {
      projectId: project3.id,
      title: 'Đọc chương Thiết kế hệ thống chịu lỗi & nhân bản dữ liệu',
      description: 'Tóm tắt các cơ chế đồng bộ, đọc-ghi và xử lý phân mảnh mạng.',
      category: 'reading',
      cognitiveLoad: 2,
      estimatedMinutes: 35,
      priority: 'medium',
      deadline: deadline3,
      dependsOnTaskIds: [],
    });
    await this.projects.createTask(accountId, {
      projectId: project3.id,
      title: 'Ghi chú sơ đồ áp dụng cho hệ thống hiện tại',
      description: 'Phác thảo phương án sao lưu và phục hồi tự động cho dịch vụ nền.',
      category: 'writing',
      cognitiveLoad: 2,
      estimatedMinutes: 30,
      priority: 'low',
      deadline: deadline3,
      dependsOnTaskIds: [p3t1.id],
    });

    const todayKey = now.toISOString().slice(0, 10);
    const existingHabits = await this.habits.list(accountId, todayKey);
    const habitDefs = [
      { title: 'Chạy bộ buổi sáng', time: '07:30', duration: 30, desc: 'Duy trì thể lực và sự tỉnh táo trước giờ làm việc.' },
      { title: 'Đọc sách chuyên môn', time: '21:30', duration: 30, desc: 'Đọc và tóm tắt ý chính 30 phút mỗi tối.' },
    ];
    let createdHabits = 0;
    const seededHabitIds: string[] = [];
    for (const def of habitDefs) {
      let habit = existingHabits.find(h => h.title === def.title);
      if (!habit) {
        habit = await this.habits.create(
          accountId,
          { title: def.title, description: def.desc, frequency: 'daily', targetPerWeek: 7, reminderTime: def.time },
          todayKey,
        );
        createdHabits++;
      }
      seededHabitIds.push(habit.id);
      await this.projects.upsertHabitSlot(accountId, {
        habitId: habit.id,
        preferredStartTime: def.time,
        durationMinutes: def.duration,
        rigidity: 'hard',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      });
    }

    // Seed natural 10-week (70-day) habit check-in history so Activity Heatmap populates realistically
    const habitLogTasks: Array<Promise<unknown>> = [];
    for (let offset = 1; offset <= 69; offset++) {
      const logDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset))
        .toISOString()
        .slice(0, 10);
      if (seededHabitIds[0] && (offset <= 3 || (offset % 3 !== 2 && offset % 11 !== 4))) {
        habitLogTasks.push(this.habits.toggleLog(accountId, seededHabitIds[0], { logDate, completed: true }));
      }
      if (seededHabitIds[1] && (offset <= 2 || ((offset % 2 === 0 || offset % 5 === 1) && offset % 9 !== 0))) {
        habitLogTasks.push(this.habits.toggleLog(accountId, seededHabitIds[1], { logDate, completed: true }));
      }
    }
    await Promise.all(habitLogTasks);

    const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0);
    const todayEndMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 55, 0);
    const overdueEndMs = Math.max(todayStartMs + 5 * 60_000, now.getTime() - 30 * 60_000);
    const overdueStartMs = Math.max(todayStartMs, overdueEndMs - 45 * 60_000);
    const up2StartMs = Math.min(todayEndMs - 50 * 60_000, now.getTime() + 30 * 60_000);
    const up2EndMs = up2StartMs + 45 * 60_000;
    const up3StartMs = Math.min(todayEndMs - 45 * 60_000, now.getTime() + 120 * 60_000);
    const up3EndMs = up3StartMs + 45 * 60_000;

    await Promise.all([
      this.projects.createScheduleBlock(accountId, {
        taskId: p1t1.id,
        title: p1t1.title,
        startAt: new Date(overdueStartMs).toISOString(),
        endAt: new Date(overdueEndMs).toISOString(),
        source: 'manual',
        locked: false,
      }),
      this.projects.createScheduleBlock(accountId, {
        taskId: p1t2.id,
        title: p1t2.title,
        startAt: new Date(up2StartMs).toISOString(),
        endAt: new Date(up2EndMs).toISOString(),
        source: 'cpsat',
        locked: false,
      }),
      this.projects.createScheduleBlock(accountId, {
        taskId: p2t2.id,
        title: p2t2.title,
        startAt: new Date(up3StartMs).toISOString(),
        endAt: new Date(up3EndMs).toISOString(),
        source: 'cpsat',
        locked: false,
      }),
    ]);

    for (const sample of DEMO_TELEMETRY_SAMPLES) {
      const started = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - sample.dayOffset, sample.hourUtc, 30, 0));
      await this.projects.recordTelemetry(accountId, {
        taskId: p1t2.id,
        category: sample.category,
        plannedMinutes: sample.planned,
        actualFocusSeconds: sample.actualMin * 60,
        interruptionCount: sample.interruptions,
        completed: sample.completed,
        startedAt: started.toISOString(),
        handoverNote: null,
      });
    }

    return {
      alreadySeeded: false,
      projectId: project1.id,
      projectTitle: project1.title,
      createdTasks: 10,
      createdRagDocuments: 2,
      createdHabits,
      createdTelemetrySessions: DEMO_TELEMETRY_SAMPLES.length,
    };
  }

  async getSummary(accountId: string): Promise<{ telemetry: PilotTelemetrySummary; evaluation: PilotEvaluation | null }> {
    const [telemetry, existing] = await Promise.all([
      this.computeTelemetrySummary(accountId),
      this.repository.findByAccountId(accountId),
    ]);
    return { telemetry, evaluation: existing ? toDto(existing) : null };
  }

  async submitEvaluation(accountId: string, input: SubmitPilotEvaluation): Promise<PilotEvaluation> {
    const telemetry = await this.computeTelemetrySummary(accountId);
    const susScore = computeSusScore(input.susAnswers);
    const tlxWorkloadScore = computeRawTlxScore(input.nasaTlx);
    const saved = await this.repository.upsert({
      accountId,
      participantCode: toParticipantCode(accountId),
      role: input.role,
      susAnswers: [...input.susAnswers],
      susScore,
      nasaTlx: input.nasaTlx,
      tlxWorkloadScore,
      perceivedTimeSavedMinutes: input.perceivedTimeSavedMinutes,
      feedbackNote: input.feedbackNote?.trim() ? input.feedbackNote.trim() : null,
      telemetry,
      now: new Date(),
    });
    return toDto(saved);
  }

  async exportAnonymizedDataset(): Promise<{ generatedAt: string; count: number; rows: AnonymizedPilotExportRow[] }> {
    const rows = await this.repository.listAllForExport();
    return { generatedAt: new Date().toISOString(), count: rows.length, rows };
  }

  private async computeTelemetrySummary(accountId: string): Promise<PilotTelemetrySummary> {
    const [changesets, telemetryRows] = await Promise.all([
      this.agentGateway.listChangeSets(accountId),
      this.projects.listTelemetry(accountId, 200),
    ]);
    const totalChangeSets = changesets.length;
    const appliedOnly = changesets.filter(c => c.status === 'applied').length;
    const undoneChangeSets = changesets.filter(c => c.status === 'undone').length;
    const acceptedCount = appliedOnly + undoneChangeSets;
    const planAcceptanceRatePct = totalChangeSets > 0 ? round2((acceptedCount / totalChangeSets) * 100) : 0;
    const undoRatePct = acceptedCount > 0 ? round2((undoneChangeSets / acceptedCount) * 100) : 0;

    const completedPomodoros = telemetryRows.filter(row => row.completed).length;
    const meanInterruptionCount =
      telemetryRows.length > 0
        ? round2(telemetryRows.reduce((sum, row) => sum + row.interruptionCount, 0) / telemetryRows.length)
        : 0;

    return {
      totalChangeSets,
      appliedChangeSets: acceptedCount,
      undoneChangeSets,
      planAcceptanceRatePct,
      undoRatePct,
      completedPomodoros,
      meanInterruptionCount,
    };
  }
}
