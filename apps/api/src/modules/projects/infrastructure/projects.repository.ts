import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, inArray, lt, lte } from 'drizzle-orm';
import type {
  AgentAppliedReceipt,
  AgentAppliedTaskSnapshot,
  CognitiveLoad,
  CreateProject,
  CreateScheduleBlock,
  CreateTaskNode,
  HabitRigidity,
  HabitSlot,
  PlannerPriority,
  PomodoroTelemetry,
  Project,
  ProjectStatus,
  RecordPomodoroTelemetry,
  ScheduleBlock,
  ScheduleBlockSource,
  TaskCategory,
  TaskDagStatus,
  TaskNode,
  UpdateProject,
  UpdateTaskNode,
  UpsertHabitSlot,
  VerifiedAgentPlan,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { ProjectsRepositoryPort } from '../application/projects.ports';
import { assertAcyclicTaskGraph } from '../domain/dag-validation';
import { ProjectsNotFoundError } from '../domain/projects.errors';
import { habitSlots, pomodoroTelemetry, projects, scheduleBlocks, taskDependencies, tasks } from './projects.schema';
import { habits } from '../../habits/infrastructure/habits.schema';

function toProjectDto(row: typeof projects.$inferSelect): Project {
  return {
    id: row.id,
    title: row.title,
    goal: row.goal,
    deadline: row.deadline ? row.deadline.toISOString() : null,
    status: row.status as ProjectStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTaskDto(row: typeof tasks.$inferSelect, deps: string[]): TaskNode {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    description: row.description,
    category: row.category as TaskCategory,
    cognitiveLoad: row.cognitiveLoad as CognitiveLoad,
    estimatedMinutes: row.estimatedMinutes,
    calibratedMinutes: row.calibratedMinutes,
    priority: row.priority as PlannerPriority,
    status: row.status as TaskDagStatus,
    deadline: row.deadline ? row.deadline.toISOString() : null,
    dependsOnTaskIds: deps,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toScheduleBlockDto(row: typeof scheduleBlocks.$inferSelect): ScheduleBlock {
  return {
    id: row.id,
    taskId: row.taskId,
    title: row.title,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    source: row.source as ScheduleBlockSource,
    locked: row.locked,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toHabitSlotDto(row: typeof habitSlots.$inferSelect): HabitSlot {
  return {
    id: row.id,
    habitId: row.habitId,
    preferredStartTime: row.preferredStartTime,
    durationMinutes: row.durationMinutes,
    rigidity: row.rigidity as HabitRigidity,
    daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTelemetryDto(row: typeof pomodoroTelemetry.$inferSelect): PomodoroTelemetry {
  return {
    id: row.id,
    sessionId: row.sessionId,
    taskId: row.taskId,
    category: row.category as TaskCategory,
    plannedMinutes: row.plannedMinutes,
    actualFocusSeconds: row.actualFocusSeconds,
    interruptionCount: row.interruptionCount,
    completed: row.completed,
    startedAt: row.startedAt.toISOString(),
    handoverNote: row.handoverNote,
    recordedAt: row.recordedAt.toISOString(),
  };
}

@Injectable()
export class DrizzleProjectsRepository implements ProjectsRepositoryPort {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async listProjects(accountId: string): Promise<Project[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(projects)
      .where(eq(projects.accountId, accountId))
      .orderBy(desc(projects.updatedAt));
    return rows.map(toProjectDto);
  }

  async findProject(accountId: string, id: string): Promise<Project | null> {
    const [row] = await this.transactions
      .reader()
      .select()
      .from(projects)
      .where(and(eq(projects.id, id), eq(projects.accountId, accountId)));
    return row ? toProjectDto(row) : null;
  }

  async createProject(accountId: string, input: CreateProject): Promise<Project> {
    const [row] = await this.transactions
      .reader()
      .insert(projects)
      .values({
        accountId,
        title: input.title,
        goal: input.goal ?? null,
        deadline: input.deadline ? new Date(input.deadline) : null,
      })
      .returning();
    return toProjectDto(row);
  }

  async updateProject(accountId: string, id: string, input: UpdateProject): Promise<Project | null> {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.goal !== undefined) patch.goal = input.goal;
    if (input.deadline !== undefined) patch.deadline = input.deadline ? new Date(input.deadline) : null;
    if (input.status !== undefined) patch.status = input.status;

    const [row] = await this.transactions
      .reader()
      .update(projects)
      .set(patch)
      .where(and(eq(projects.id, id), eq(projects.accountId, accountId)))
      .returning();
    return row ? toProjectDto(row) : null;
  }

  async removeProject(accountId: string, id: string): Promise<boolean> {
    const rows = await this.transactions
      .reader()
      .delete(projects)
      .where(and(eq(projects.id, id), eq(projects.accountId, accountId)))
      .returning({ id: projects.id });
    return rows.length > 0;
  }

  async listTasks(accountId: string, projectId?: string): Promise<TaskNode[]> {
    const db = this.transactions.reader();
    const conditions = [eq(tasks.accountId, accountId)];
    if (projectId) conditions.push(eq(tasks.projectId, projectId));
    const taskRows = await db
      .select()
      .from(tasks)
      .where(and(...conditions))
      .orderBy(asc(tasks.createdAt));

    if (taskRows.length === 0) return [];
    const deps = await db
      .select()
      .from(taskDependencies)
      .where(eq(taskDependencies.accountId, accountId));
    const depMap = new Map<string, string[]>();
    for (const dep of deps) {
      const list = depMap.get(dep.taskId) ?? [];
      list.push(dep.dependsOnTaskId);
      depMap.set(dep.taskId, list);
    }
    return taskRows.map(row => toTaskDto(row, depMap.get(row.id) ?? []));
  }

  async findTask(accountId: string, id: string): Promise<TaskNode | null> {
    const db = this.transactions.reader();
    const [row] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.accountId, accountId)));
    if (!row) return null;
    const deps = await db
      .select({ dependsOnTaskId: taskDependencies.dependsOnTaskId })
      .from(taskDependencies)
      .where(and(eq(taskDependencies.taskId, id), eq(taskDependencies.accountId, accountId)));
    return toTaskDto(row, deps.map(d => d.dependsOnTaskId));
  }

  async listAllDependencies(accountId: string): Promise<Array<{ taskId: string; dependsOnTaskId: string }>> {
    return this.transactions
      .reader()
      .select({
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      })
      .from(taskDependencies)
      .where(eq(taskDependencies.accountId, accountId));
  }

  async countOwnedTasks(accountId: string, taskIds: readonly string[]): Promise<number> {
    if (taskIds.length === 0) return 0;
    const rows = await this.transactions
      .reader()
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.accountId, accountId), inArray(tasks.id, [...taskIds])));
    return rows.length;
  }

  async createTask(accountId: string, input: CreateTaskNode): Promise<TaskNode> {
    const db = this.transactions.reader();
    const [row] = await db
      .insert(tasks)
      .values({
        accountId,
        projectId: input.projectId,
        title: input.title,
        description: input.description ?? null,
        category: input.category ?? 'deep_work',
        cognitiveLoad: input.cognitiveLoad ?? 2,
        estimatedMinutes: input.estimatedMinutes ?? 25,
        priority: input.priority ?? 'medium',
        deadline: input.deadline ? new Date(input.deadline) : null,
      })
      .returning();

    const deps = input.dependsOnTaskIds ?? [];
    if (deps.length > 0) {
      await db.insert(taskDependencies).values(
        deps.map(dependsOnTaskId => ({
          taskId: row.id,
          dependsOnTaskId,
          accountId,
        })),
      );
    }
    return toTaskDto(row, deps);
  }

  async updateTask(accountId: string, id: string, input: UpdateTaskNode): Promise<TaskNode | null> {
    const db = this.transactions.reader();
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description;
    if (input.category !== undefined) patch.category = input.category;
    if (input.cognitiveLoad !== undefined) patch.cognitiveLoad = input.cognitiveLoad;
    if (input.estimatedMinutes !== undefined) patch.estimatedMinutes = input.estimatedMinutes;
    if (input.calibratedMinutes !== undefined) patch.calibratedMinutes = input.calibratedMinutes;
    if (input.priority !== undefined) patch.priority = input.priority;
    if (input.status !== undefined) patch.status = input.status;
    if (input.deadline !== undefined) patch.deadline = input.deadline ? new Date(input.deadline) : null;

    const [row] = await db
      .update(tasks)
      .set(patch)
      .where(and(eq(tasks.id, id), eq(tasks.accountId, accountId)))
      .returning();
    if (!row) return null;

    if (input.dependsOnTaskIds !== undefined) {
      await db
        .delete(taskDependencies)
        .where(and(eq(taskDependencies.taskId, id), eq(taskDependencies.accountId, accountId)));
      if (input.dependsOnTaskIds.length > 0) {
        await db.insert(taskDependencies).values(
          input.dependsOnTaskIds.map(dependsOnTaskId => ({
            taskId: id,
            dependsOnTaskId,
            accountId,
          })),
        );
      }
      return toTaskDto(row, input.dependsOnTaskIds);
    }

    const deps = await db
      .select({ dependsOnTaskId: taskDependencies.dependsOnTaskId })
      .from(taskDependencies)
      .where(and(eq(taskDependencies.taskId, id), eq(taskDependencies.accountId, accountId)));
    return toTaskDto(row, deps.map(d => d.dependsOnTaskId));
  }

  async removeTask(accountId: string, id: string): Promise<boolean> {
    const rows = await this.transactions
      .reader()
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.accountId, accountId)))
      .returning({ id: tasks.id });
    return rows.length > 0;
  }

  async listScheduleBlocks(accountId: string, range?: { from?: string; to?: string }): Promise<ScheduleBlock[]> {
    const conditions = [eq(scheduleBlocks.accountId, accountId)];
    if (range?.from) conditions.push(gte(scheduleBlocks.endAt, new Date(range.from)));
    if (range?.to) conditions.push(lte(scheduleBlocks.startAt, new Date(range.to)));
    const rows = await this.transactions
      .reader()
      .select()
      .from(scheduleBlocks)
      .where(and(...conditions))
      .orderBy(asc(scheduleBlocks.startAt));
    return rows.map(toScheduleBlockDto);
  }

  async createScheduleBlock(accountId: string, input: CreateScheduleBlock): Promise<ScheduleBlock> {
    const [row] = await this.transactions
      .reader()
      .insert(scheduleBlocks)
      .values({
        accountId,
        taskId: input.taskId ?? null,
        title: input.title,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        source: input.source ?? 'manual',
        locked: input.locked ?? false,
      })
      .returning();
    return toScheduleBlockDto(row);
  }

  async removeScheduleBlock(accountId: string, id: string): Promise<boolean> {
    const rows = await this.transactions
      .reader()
      .delete(scheduleBlocks)
      .where(and(eq(scheduleBlocks.id, id), eq(scheduleBlocks.accountId, accountId)))
      .returning({ id: scheduleBlocks.id });
    return rows.length > 0;
  }

  async listHabitSlots(accountId: string): Promise<HabitSlot[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(habitSlots)
      .where(eq(habitSlots.accountId, accountId));
    return rows.map(toHabitSlotDto);
  }

  async upsertHabitSlot(accountId: string, input: UpsertHabitSlot): Promise<HabitSlot | null> {
    const db = this.transactions.reader();
    const [ownedHabit] = await db
      .select({ id: habits.id })
      .from(habits)
      .where(and(eq(habits.id, input.habitId), eq(habits.accountId, accountId)));
    if (!ownedHabit) return null;

    const [row] = await db
      .insert(habitSlots)
      .values({
        habitId: input.habitId,
        accountId,
        preferredStartTime: input.preferredStartTime ?? null,
        durationMinutes: input.durationMinutes ?? 30,
        rigidity: input.rigidity ?? 'soft',
        daysOfWeek: input.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [habitSlots.habitId],
        set: {
          preferredStartTime: input.preferredStartTime ?? null,
          durationMinutes: input.durationMinutes ?? 30,
          rigidity: input.rigidity ?? 'soft',
          daysOfWeek: input.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
          updatedAt: new Date(),
        },
      })
      .returning();
    return toHabitSlotDto(row);
  }

  async listTelemetry(accountId: string, limit = 100): Promise<PomodoroTelemetry[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(pomodoroTelemetry)
      .where(eq(pomodoroTelemetry.accountId, accountId))
      .orderBy(desc(pomodoroTelemetry.recordedAt))
      .limit(limit);
    return rows.map(toTelemetryDto);
  }

  async recordTelemetry(accountId: string, input: RecordPomodoroTelemetry): Promise<PomodoroTelemetry> {
    const [row] = await this.transactions
      .reader()
      .insert(pomodoroTelemetry)
      .values({
        accountId,
        sessionId: input.sessionId ?? null,
        taskId: input.taskId ?? null,
        category: input.category ?? 'deep_work',
        plannedMinutes: input.plannedMinutes,
        actualFocusSeconds: input.actualFocusSeconds,
        interruptionCount: input.interruptionCount ?? 0,
        completed: input.completed,
        startedAt: new Date(input.startedAt),
        handoverNote: input.handoverNote ?? null,
      })
      .returning();
    return toTelemetryDto(row);
  }

  async applyAgentPlan(
    accountId: string,
    input: { horizonStart: string; horizonEnd: string; plan: VerifiedAgentPlan },
    context?: TransactionContext,
  ): Promise<AgentAppliedReceipt> {
    const db = this.transactions.reader(context);
    const { horizonStart, horizonEnd, plan } = input;

    const distinctProjectIds = Array.from(new Set(plan.tasksToUpsert.map(t => t.projectId)));
    if (distinctProjectIds.length > 0) {
      const ownedProjects = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.accountId, accountId), inArray(projects.id, distinctProjectIds)));
      if (ownedProjects.length !== distinctProjectIds.length) {
        throw new ProjectsNotFoundError('Project not found');
      }
    }

    const referencedExistingIds = Array.from(
      new Set([
        ...plan.tasksToUpsert.flatMap(t => (t.existingTaskId ? [t.existingTaskId] : [])),
        ...plan.scheduleBlocksToReplace.flatMap(b => (b.existingTaskId ? [b.existingTaskId] : [])),
      ]),
    );
    const upsertedExistingIds = Array.from(
      new Set(plan.tasksToUpsert.flatMap(t => (t.existingTaskId ? [t.existingTaskId] : []))),
    );
    const upsertedExistingSet = new Set(upsertedExistingIds);

    const prevDepsByTaskId = new Map<string, string[]>();
    const updatedTasksBefore: AgentAppliedTaskSnapshot[] = [];

    if (referencedExistingIds.length > 0) {
      const existingRows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.accountId, accountId), inArray(tasks.id, referencedExistingIds)));
      if (existingRows.length !== referencedExistingIds.length) {
        throw new ProjectsNotFoundError('Task not found');
      }

      if (upsertedExistingIds.length > 0) {
        const depRows = await db
          .select({
            taskId: taskDependencies.taskId,
            dependsOnTaskId: taskDependencies.dependsOnTaskId,
          })
          .from(taskDependencies)
          .where(and(eq(taskDependencies.accountId, accountId), inArray(taskDependencies.taskId, upsertedExistingIds)));

        for (const dep of depRows) {
          const list = prevDepsByTaskId.get(dep.taskId) ?? [];
          list.push(dep.dependsOnTaskId);
          prevDepsByTaskId.set(dep.taskId, list);
        }

        for (const row of existingRows) {
          if (!upsertedExistingSet.has(row.id)) continue;
          updatedTasksBefore.push({
            id: row.id,
            calibratedMinutes: row.calibratedMinutes,
            priority: row.priority as PlannerPriority,
            deadline: row.deadline ? row.deadline.toISOString() : null,
            dependsOnTaskIds: prevDepsByTaskId.get(row.id) ?? [],
          });
        }
      }
    }

    const now = new Date();
    const tempIdToTaskId = new Map<string, string>();
    const createdTaskIds: string[] = [];

    for (const item of plan.tasksToUpsert) {
      if (item.existingTaskId) {
        await db
          .update(tasks)
          .set({
            calibratedMinutes: item.calibratedMinutes,
            priority: item.priority,
            deadline: item.deadline ? new Date(item.deadline) : null,
            updatedAt: now,
          })
          .where(and(eq(tasks.id, item.existingTaskId), eq(tasks.accountId, accountId)));
        tempIdToTaskId.set(item.tempId, item.existingTaskId);
      } else {
        const [inserted] = await db
          .insert(tasks)
          .values({
            accountId,
            projectId: item.projectId,
            title: item.title,
            description: item.description ?? null,
            category: item.category,
            cognitiveLoad: item.cognitiveLoad,
            estimatedMinutes: item.estimatedMinutes,
            calibratedMinutes: item.calibratedMinutes,
            priority: item.priority,
            deadline: item.deadline ? new Date(item.deadline) : null,
          })
          .returning({ id: tasks.id });
        createdTaskIds.push(inserted.id);
        tempIdToTaskId.set(item.tempId, inserted.id);
      }
    }

    for (const item of plan.tasksToUpsert) {
      const taskId = tempIdToTaskId.get(item.tempId);
      if (!taskId) continue;

      const mappedDeps = item.dependsOnTempIds.map(depTemp => {
        const mapped = tempIdToTaskId.get(depTemp);
        if (!mapped) throw new ProjectsNotFoundError('Dependency task not found');
        return mapped;
      });
      const mergedDeps = item.existingTaskId
        ? Array.from(new Set([...(prevDepsByTaskId.get(item.existingTaskId) ?? []), ...mappedDeps]))
        : Array.from(new Set(mappedDeps));

      await db
        .delete(taskDependencies)
        .where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.accountId, accountId)));
      if (mergedDeps.length > 0) {
        await db.insert(taskDependencies).values(
          mergedDeps.map(dependsOnTaskId => ({
            taskId,
            dependsOnTaskId,
            accountId,
          })),
        );
      }
    }

    const allEdges = await db
      .select({
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      })
      .from(taskDependencies)
      .where(eq(taskDependencies.accountId, accountId));
    assertAcyclicTaskGraph(allEdges);

    const hStart = new Date(horizonStart);
    const hEnd = new Date(horizonEnd);
    const unlockedInHorizon = await db
      .select()
      .from(scheduleBlocks)
      .where(
        and(
          eq(scheduleBlocks.accountId, accountId),
          eq(scheduleBlocks.locked, false),
          gt(scheduleBlocks.endAt, hStart),
          lt(scheduleBlocks.startAt, hEnd),
        ),
      )
      .orderBy(asc(scheduleBlocks.startAt));

    const deletedScheduleBlocks = unlockedInHorizon.map(toScheduleBlockDto);
    if (unlockedInHorizon.length > 0) {
      await db
        .delete(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.accountId, accountId),
            inArray(scheduleBlocks.id, unlockedInHorizon.map(row => row.id)),
          ),
        );
    }

    const createdScheduleBlockIds: string[] = [];
    if (plan.scheduleBlocksToReplace.length > 0) {
      const insertedBlocks = await db
        .insert(scheduleBlocks)
        .values(
          plan.scheduleBlocksToReplace.map(blk => ({
            accountId,
            taskId: tempIdToTaskId.get(blk.taskTempId) ?? blk.existingTaskId ?? null,
            title: blk.title,
            startAt: new Date(blk.startAt),
            endAt: new Date(blk.endAt),
            source: 'cpsat',
            locked: false,
          })),
        )
        .returning({ id: scheduleBlocks.id });
      for (const row of insertedBlocks) {
        createdScheduleBlockIds.push(row.id);
      }
    }

    return {
      createdTaskIds,
      updatedTasksBefore,
      deletedScheduleBlocks,
      createdScheduleBlockIds,
    };
  }

  async revertAgentPlan(
    accountId: string,
    receipt: AgentAppliedReceipt,
    context?: TransactionContext,
  ): Promise<void> {
    const db = this.transactions.reader(context);

    if (receipt.createdScheduleBlockIds.length > 0) {
      await db
        .delete(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.accountId, accountId),
            inArray(scheduleBlocks.id, receipt.createdScheduleBlockIds),
          ),
        );
    }

    if (receipt.deletedScheduleBlocks.length > 0) {
      const referencedTaskIds = Array.from(
        new Set(receipt.deletedScheduleBlocks.flatMap(b => (b.taskId ? [b.taskId] : []))),
      );
      const ownedTaskIds = new Set<string>();
      if (referencedTaskIds.length > 0) {
        const owned = await db
          .select({ id: tasks.id })
          .from(tasks)
          .where(and(eq(tasks.accountId, accountId), inArray(tasks.id, referencedTaskIds)));
        for (const row of owned) ownedTaskIds.add(row.id);
      }

      await db
        .insert(scheduleBlocks)
        .values(
          receipt.deletedScheduleBlocks.map(blk => ({
            id: blk.id,
            accountId,
            taskId: blk.taskId && ownedTaskIds.has(blk.taskId) ? blk.taskId : null,
            title: blk.title,
            startAt: new Date(blk.startAt),
            endAt: new Date(blk.endAt),
            source: blk.source,
            locked: blk.locked,
            createdAt: new Date(blk.createdAt),
            updatedAt: new Date(blk.updatedAt),
          })),
        )
        .onConflictDoNothing({ target: scheduleBlocks.id });
    }

    const createdTaskSet = new Set(receipt.createdTaskIds);
    const now = new Date();
    for (const snap of receipt.updatedTasksBefore) {
      const [existing] = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, snap.id), eq(tasks.accountId, accountId)));
      if (!existing) continue;

      await db
        .update(tasks)
        .set({
          calibratedMinutes: snap.calibratedMinutes,
          priority: snap.priority,
          deadline: snap.deadline ? new Date(snap.deadline) : null,
          updatedAt: now,
        })
        .where(and(eq(tasks.id, snap.id), eq(tasks.accountId, accountId)));

      await db
        .delete(taskDependencies)
        .where(and(eq(taskDependencies.taskId, snap.id), eq(taskDependencies.accountId, accountId)));

      const candidateDeps = snap.dependsOnTaskIds.filter(depId => !createdTaskSet.has(depId));
      if (candidateDeps.length > 0) {
        const validDeps = await db
          .select({ id: tasks.id })
          .from(tasks)
          .where(and(eq(tasks.accountId, accountId), inArray(tasks.id, candidateDeps)));
        if (validDeps.length > 0) {
          await db.insert(taskDependencies).values(
            validDeps.map(dep => ({
              taskId: snap.id,
              dependsOnTaskId: dep.id,
              accountId,
            })),
          );
        }
      }
    }

    if (receipt.createdTaskIds.length > 0) {
      await db
        .delete(tasks)
        .where(and(eq(tasks.accountId, accountId), inArray(tasks.id, receipt.createdTaskIds)));
    }

    const remainingEdges = await db
      .select({
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      })
      .from(taskDependencies)
      .where(eq(taskDependencies.accountId, accountId));
    assertAcyclicTaskGraph(remainingEdges);
  }
}
