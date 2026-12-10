import type {
  AgentAppliedReceipt,
  CreateProject,
  CreateScheduleBlock,
  CreateTaskNode,
  HabitSlot,
  PomodoroTelemetry,
  Project,
  RecordPomodoroTelemetry,
  ScheduleBlock,
  TaskNode,
  UpdateProject,
  UpdateTaskNode,
  UpsertHabitSlot,
  VerifiedAgentPlan,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';

export const PROJECTS_ACCESS = Symbol('PROJECTS_ACCESS');

export interface ProjectsAccess {
  listProjects(accountId: string): Promise<Project[]>;
  createProject(accountId: string, input: CreateProject): Promise<Project>;
  updateProject(accountId: string, id: string, input: UpdateProject): Promise<Project>;
  removeProject(accountId: string, id: string): Promise<void>;

  listTasks(accountId: string, projectId?: string): Promise<TaskNode[]>;
  createTask(accountId: string, input: CreateTaskNode): Promise<TaskNode>;
  updateTask(accountId: string, id: string, input: UpdateTaskNode): Promise<TaskNode>;
  removeTask(accountId: string, id: string): Promise<void>;

  listScheduleBlocks(accountId: string, range?: { from?: string; to?: string }): Promise<ScheduleBlock[]>;
  createScheduleBlock(accountId: string, input: CreateScheduleBlock): Promise<ScheduleBlock>;
  removeScheduleBlock(accountId: string, id: string): Promise<void>;

  listHabitSlots(accountId: string): Promise<HabitSlot[]>;
  upsertHabitSlot(accountId: string, input: UpsertHabitSlot): Promise<HabitSlot>;

  listTelemetry(accountId: string, limit?: number): Promise<PomodoroTelemetry[]>;
  recordTelemetry(accountId: string, input: RecordPomodoroTelemetry): Promise<PomodoroTelemetry>;

  applyAgentPlan(
    accountId: string,
    input: { horizonStart: string; horizonEnd: string; plan: VerifiedAgentPlan },
    context?: TransactionContext,
  ): Promise<AgentAppliedReceipt>;
  revertAgentPlan(accountId: string, receipt: AgentAppliedReceipt, context?: TransactionContext): Promise<void>;
}

export interface ProjectsRepositoryPort {
  listProjects(accountId: string): Promise<Project[]>;
  findProject(accountId: string, id: string): Promise<Project | null>;
  createProject(accountId: string, input: CreateProject): Promise<Project>;
  updateProject(accountId: string, id: string, input: UpdateProject): Promise<Project | null>;
  removeProject(accountId: string, id: string): Promise<boolean>;

  listTasks(accountId: string, projectId?: string): Promise<TaskNode[]>;
  findTask(accountId: string, id: string): Promise<TaskNode | null>;
  listAllDependencies(accountId: string): Promise<Array<{ taskId: string; dependsOnTaskId: string }>>;
  countOwnedTasks(accountId: string, taskIds: readonly string[]): Promise<number>;
  createTask(accountId: string, input: CreateTaskNode): Promise<TaskNode>;
  updateTask(accountId: string, id: string, input: UpdateTaskNode): Promise<TaskNode | null>;
  removeTask(accountId: string, id: string): Promise<boolean>;

  listScheduleBlocks(accountId: string, range?: { from?: string; to?: string }): Promise<ScheduleBlock[]>;
  createScheduleBlock(accountId: string, input: CreateScheduleBlock): Promise<ScheduleBlock>;
  removeScheduleBlock(accountId: string, id: string): Promise<boolean>;

  listHabitSlots(accountId: string): Promise<HabitSlot[]>;
  upsertHabitSlot(accountId: string, input: UpsertHabitSlot): Promise<HabitSlot | null>;

  listTelemetry(accountId: string, limit?: number): Promise<PomodoroTelemetry[]>;
  recordTelemetry(accountId: string, input: RecordPomodoroTelemetry): Promise<PomodoroTelemetry>;

  applyAgentPlan(
    accountId: string,
    input: { horizonStart: string; horizonEnd: string; plan: VerifiedAgentPlan },
    context?: TransactionContext,
  ): Promise<AgentAppliedReceipt>;
  revertAgentPlan(accountId: string, receipt: AgentAppliedReceipt, context?: TransactionContext): Promise<void>;
}
