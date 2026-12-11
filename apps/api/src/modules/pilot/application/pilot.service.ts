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

const DEMO_PROJECT_TITLE = 'Khóa luận Hệ đa tác tử Neuro-Symbolic';

const DEMO_RAG_CONTENT = [
  'Đề cương nghiên cứu: Hệ thống Pyneath kết hợp LangGraph State Graph, Empirical Bayes Shrinkage Calibrator và Google OR-Tools CP-SAT.',
  'Giai đoạn 1: Khảo sát Planning Fallacy và chuẩn hóa bài toán Task DAG không chu trình.',
  'Giai đoạn 2: Cài đặt bộ hiệu chỉnh thời lượng theo nhóm tải nhận thức (coding, reading, writing, deep_work, admin) và đường cong năng lượng E(h).',
  'Giai đoạn 3: Ràng buộc NoOverlap bảo vệ khung giờ thói quen cứng (07:30 và 17:30) và thứ tự phụ thuộc DAG.',
  'Giai đoạn 4: Vòng lặp Critic tự sửa tối đa 3 lượt, phát luồng SSE Execution Trace và lưu AgentChangeSet hỗ trợ Approve/Undo nguyên tử.',
].join('\n');

const DEMO_TELEMETRY_SAMPLES = [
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
    const existingDemo = existingProjects.find(p => p.title === DEMO_PROJECT_TITLE);
    if (existingDemo) {
      return {
        alreadySeeded: true,
        projectId: existingDemo.id,
        projectTitle: existingDemo.title,
        createdTasks: 0,
        createdRagDocuments: 0,
        createdHabits: 0,
        createdTelemetrySessions: 0,
      };
    }

    const now = new Date();
    const deadline = new Date(now.getTime() + 14 * 86_400_000).toISOString();
    const project = await this.projects.createProject(accountId, {
      title: DEMO_PROJECT_TITLE,
      goal: 'Phân rã đề cương từ RAG, hiệu chỉnh thời lượng Empirical Bayes và xếp lịch CP-SAT không trùng Habit.',
      deadline,
    });

    await this.rag.ingestNote(accountId, {
      projectId: project.id,
      title: 'Đặc tả hệ đa tác tử Neuro-Symbolic',
      content: DEMO_RAG_CONTENT,
    });

    const t1 = await this.projects.createTask(accountId, {
      projectId: project.id,
      title: 'Tổng hợp tài liệu nền (LangGraph, RRF, CP-SAT)',
      description: 'Đọc và trích xuất ràng buộc bài toán từ đề cương dự án.',
      category: 'reading',
      cognitiveLoad: 2,
      estimatedMinutes: 30,
      priority: 'high',
      deadline,
      dependsOnTaskIds: [],
    });
    const t2 = await this.projects.createTask(accountId, {
      projectId: project.id,
      title: 'Cài đặt Empirical Bayes Calibrator & E(h)',
      description: 'Ước lượng hệ số co rút hậu nghiệm theo dữ liệu Pomodoro 7 ngày.',
      category: 'coding',
      cognitiveLoad: 3,
      estimatedMinutes: 45,
      priority: 'high',
      deadline,
      dependsOnTaskIds: [t1.id],
    });
    const t3 = await this.projects.createTask(accountId, {
      projectId: project.id,
      title: 'Mô hình hóa Google OR-Tools CP-SAT Scheduler',
      description: 'Cài đặt ràng buộc NoOverlap, precedence DAG và hàm mục tiêu ổn định lịch.',
      category: 'coding',
      cognitiveLoad: 3,
      estimatedMinutes: 50,
      priority: 'high',
      deadline,
      dependsOnTaskIds: [t1.id],
    });
    const t4 = await this.projects.createTask(accountId, {
      projectId: project.id,
      title: 'Tích hợp Critic Verifier & SSE Execution Trace',
      description: 'Kiểm chứng đồ thị DAG không chu trình và đồng bộ Plan Diff Approve/Undo.',
      category: 'deep_work',
      cognitiveLoad: 3,
      estimatedMinutes: 60,
      priority: 'medium',
      deadline,
      dependsOnTaskIds: [t2.id, t3.id],
    });
    await this.projects.createTask(accountId, {
      projectId: project.id,
      title: 'Chạy Benchmark Tầng 1-2 và viết Chương 5',
      description: 'Tổng hợp MAPE, Constraint Violation Rate và biểu đồ đối chứng.',
      category: 'writing',
      cognitiveLoad: 2,
      estimatedMinutes: 40,
      priority: 'medium',
      deadline,
      dependsOnTaskIds: [t4.id],
    });

    const todayKey = now.toISOString().slice(0, 10);
    const existingHabits = await this.habits.list(accountId, todayKey);
    const habitDefs = [
      { title: 'Đọc tài liệu buổi sáng', time: '07:30', duration: 30, desc: 'Bảo vệ khung giờ đọc tài liệu trước Deep Work.' },
      { title: 'Vận động & phục hồi', time: '17:30', duration: 45, desc: 'Khung giờ cố định cuối chiều giúp duy trì năng lượng.' },
    ];
    let createdHabits = 0;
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
      await this.projects.upsertHabitSlot(accountId, {
        habitId: habit.id,
        preferredStartTime: def.time,
        durationMinutes: def.duration,
        rigidity: 'hard',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      });
    }

    for (const sample of DEMO_TELEMETRY_SAMPLES) {
      const started = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - sample.dayOffset, sample.hourUtc, 30, 0));
      await this.projects.recordTelemetry(accountId, {
        taskId: t2.id,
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
      projectId: project.id,
      projectTitle: project.title,
      createdTasks: 5,
      createdRagDocuments: 1,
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
