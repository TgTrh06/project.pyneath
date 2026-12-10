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
import { assertAcyclicTaskGraph } from '../domain/dag-validation';
import { ProjectsNotFoundError } from '../domain/projects.errors';
import type { ProjectsAccess, ProjectsRepositoryPort } from './projects.ports';

export { ProjectsNotFoundError };

export class ProjectsService implements ProjectsAccess {
  constructor(private readonly repository: ProjectsRepositoryPort) {}

  listProjects(accountId: string): Promise<Project[]> {
    return this.repository.listProjects(accountId);
  }

  createProject(accountId: string, input: CreateProject): Promise<Project> {
    return this.repository.createProject(accountId, input);
  }

  async updateProject(accountId: string, id: string, input: UpdateProject): Promise<Project> {
    const updated = await this.repository.updateProject(accountId, id, input);
    if (!updated) throw new ProjectsNotFoundError('Project not found');
    return updated;
  }

  async removeProject(accountId: string, id: string): Promise<void> {
    const deleted = await this.repository.removeProject(accountId, id);
    if (!deleted) throw new ProjectsNotFoundError('Project not found');
  }

  listTasks(accountId: string, projectId?: string): Promise<TaskNode[]> {
    return this.repository.listTasks(accountId, projectId);
  }

  async createTask(accountId: string, input: CreateTaskNode): Promise<TaskNode> {
    const project = await this.repository.findProject(accountId, input.projectId);
    if (!project) throw new ProjectsNotFoundError('Project not found');

    const uniqueDeps = Array.from(new Set(input.dependsOnTaskIds ?? []));
    if (uniqueDeps.length > 0) {
      const owned = await this.repository.countOwnedTasks(accountId, uniqueDeps);
      if (owned !== uniqueDeps.length) throw new ProjectsNotFoundError('Dependency task not found');
    }

    return this.repository.createTask(accountId, { ...input, dependsOnTaskIds: uniqueDeps });
  }

  async updateTask(accountId: string, id: string, input: UpdateTaskNode): Promise<TaskNode> {
    const existing = await this.repository.findTask(accountId, id);
    if (!existing) throw new ProjectsNotFoundError('Task not found');

    if (input.dependsOnTaskIds !== undefined) {
      const uniqueDeps = Array.from(new Set(input.dependsOnTaskIds));
      if (uniqueDeps.length > 0) {
        const owned = await this.repository.countOwnedTasks(accountId, uniqueDeps);
        if (owned !== uniqueDeps.length) throw new ProjectsNotFoundError('Dependency task not found');
      }
      const existingEdges = (await this.repository.listAllDependencies(accountId)).filter(edge => edge.taskId !== id);
      const nextEdges = [
        ...existingEdges,
        ...uniqueDeps.map(dependsOnTaskId => ({ taskId: id, dependsOnTaskId })),
      ];
      assertAcyclicTaskGraph(nextEdges);
      input = { ...input, dependsOnTaskIds: uniqueDeps };
    }

    const updated = await this.repository.updateTask(accountId, id, input);
    if (!updated) throw new ProjectsNotFoundError('Task not found');
    return updated;
  }

  async removeTask(accountId: string, id: string): Promise<void> {
    const deleted = await this.repository.removeTask(accountId, id);
    if (!deleted) throw new ProjectsNotFoundError('Task not found');
  }

  listScheduleBlocks(accountId: string, range?: { from?: string; to?: string }): Promise<ScheduleBlock[]> {
    return this.repository.listScheduleBlocks(accountId, range);
  }

  async createScheduleBlock(accountId: string, input: CreateScheduleBlock): Promise<ScheduleBlock> {
    if (input.taskId) {
      const task = await this.repository.findTask(accountId, input.taskId);
      if (!task) throw new ProjectsNotFoundError('Task not found');
    }
    return this.repository.createScheduleBlock(accountId, input);
  }

  async removeScheduleBlock(accountId: string, id: string): Promise<void> {
    const deleted = await this.repository.removeScheduleBlock(accountId, id);
    if (!deleted) throw new ProjectsNotFoundError('Schedule block not found');
  }

  listHabitSlots(accountId: string): Promise<HabitSlot[]> {
    return this.repository.listHabitSlots(accountId);
  }

  async upsertHabitSlot(accountId: string, input: UpsertHabitSlot): Promise<HabitSlot> {
    const slot = await this.repository.upsertHabitSlot(accountId, input);
    if (!slot) throw new ProjectsNotFoundError('Habit not found');
    return slot;
  }

  listTelemetry(accountId: string, limit?: number): Promise<PomodoroTelemetry[]> {
    return this.repository.listTelemetry(accountId, limit);
  }

  async recordTelemetry(accountId: string, input: RecordPomodoroTelemetry): Promise<PomodoroTelemetry> {
    if (input.taskId) {
      const task = await this.repository.findTask(accountId, input.taskId);
      if (!task) throw new ProjectsNotFoundError('Task not found');
    }
    return this.repository.recordTelemetry(accountId, input);
  }

  applyAgentPlan(
    accountId: string,
    input: { horizonStart: string; horizonEnd: string; plan: VerifiedAgentPlan },
    context?: TransactionContext,
  ): Promise<AgentAppliedReceipt> {
    return this.repository.applyAgentPlan(accountId, input, context);
  }

  revertAgentPlan(accountId: string, receipt: AgentAppliedReceipt, context?: TransactionContext): Promise<void> {
    return this.repository.revertAgentPlan(accountId, receipt, context);
  }
}
