import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import {
  agentPlanResponseSchema,
  type AgentPlanResponse,
  type AgentTraceEvent,
  type AgentWorkspaceSnapshot,
} from '@pyneath/contracts';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import {
  scheduleBlocks,
  taskDependencies,
  tasks,
} from '../src/modules/projects/infrastructure/projects.schema';
import { ProjectsService } from '../src/modules/projects/application/projects.service';
import { DrizzleProjectsRepository } from '../src/modules/projects/infrastructure/projects.repository';
import { CyclicTaskDependencyError } from '../src/modules/projects/domain/dag-validation';
import {
  AgentChangeSetConflictError,
  AgentGatewayService,
} from '../src/modules/agent-gateway/application/agent-gateway.service';
import { DrizzleAgentChangeSetRepository } from '../src/modules/agent-gateway/infrastructure/agent-changeset.repository';
import type { AgentComputeClientPort } from '../src/modules/agent-gateway/application/agent-gateway.ports';
import type { DatabaseService } from '../src/platform/database/database.service';
import { transactionsFor } from './helpers/module-fixtures';

const HORIZON_START = '2026-12-10T08:00:00.000Z';
const HORIZON_END = '2026-12-10T12:00:00.000Z';

function buildTrace(): AgentTraceEvent[] {
  return [
    {
      node: 'supervisor',
      status: 'completed',
      summary: 'Phân tuyến test',
      loopIteration: 1,
      durationMs: 1,
      timestamp: '2026-12-10T08:00:00.000Z',
    },
  ];
}

test(
  'AgentGateway approveChangeSet and undoChangeSet execute atomically inside PostgresUnitOfWork and rollback on DAG cycles',
  { skip: !process.env.PYNEATH_TEST_DATABASE_URL },
  async () => {
    const schema = `agent_tx_${randomBytes(8).toString('hex')}`;
    const pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
    const client = await pool.connect();

    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      const migrations = resolve(__dirname, '../../drizzle');
      for (const name of readdirSync(migrations).filter(n => /^\d+.*\.sql$/.test(n)).sort()) {
        await client.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
      }

      const db = drizzle(client);
      const database = { db } as unknown as DatabaseService;
      const uow = transactionsFor(database);

      const [owner] = await db
        .insert(accounts)
        .values({ email: 'agent-tx@fixture.test', passwordHash: 'fixture' })
        .returning();

      const projectsRepo = new DrizzleProjectsRepository(uow);
      const projects = new ProjectsService(projectsRepo);
      const changeSetRepo = new DrizzleAgentChangeSetRepository(uow);

      let queuedPlan: AgentPlanResponse | null = null;
      const computeClient: AgentComputeClientPort = {
        health: async () => ({
          status: 'ok',
          service: 'pyneath-agent-service',
          contractVersion: '1.0.0',
          capabilities: ['langgraph_state_graph'],
        }),
        proposePlan: async () => {
          if (!queuedPlan) throw new Error('No queued plan');
          return agentPlanResponseSchema.parse(queuedPlan);
        },
        streamPlan: async () => {
          if (!queuedPlan) throw new Error('No queued plan');
          return agentPlanResponseSchema.parse(queuedPlan);
        },
      };

      const gateway = new AgentGatewayService(projects, computeClient, changeSetRepo, uow);

      // 1. Seed Project, existing task, locked block, unlocked in-horizon block, unlocked out-of-horizon block
      const project = await projects.createProject(owner.id, {
        title: 'Luận văn Pyneath',
        goal: 'Test Week 3 Transaction',
      });

      const tExisting = await projects.createTask(owner.id, {
        projectId: project.id,
        title: 'Nhiệm vụ nền tảng',
        category: 'reading',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        priority: 'low',
        dependsOnTaskIds: [],
      });

      const lockedBlock = await projects.createScheduleBlock(owner.id, {
        title: 'Họp cố định',
        startAt: '2026-12-10T08:30:00.000Z',
        endAt: '2026-12-10T09:00:00.000Z',
        source: 'manual',
        locked: true,
      });

      const unlockedOldBlock = await projects.createScheduleBlock(owner.id, {
        taskId: tExisting.id,
        title: 'Lịch cũ chưa tối ưu',
        startAt: '2026-12-10T09:00:00.000Z',
        endAt: '2026-12-10T09:30:00.000Z',
        source: 'manual',
        locked: false,
      });

      const outOfHorizonBlock = await projects.createScheduleBlock(owner.id, {
        title: 'Chiều làm tiếp',
        startAt: '2026-12-10T14:00:00.000Z',
        endAt: '2026-12-10T15:00:00.000Z',
        source: 'manual',
        locked: false,
      });

      // 2. Propose pending ChangeSet updating tExisting + creating 2 new DAG tasks + 3 CP-SAT blocks
      queuedPlan = {
        plan: {
          summaryMarkdown: '### Kế hoạch kiểm thử Approve/Undo',
          tasksToUpsert: [
            {
              tempId: 'existing-1',
              existingTaskId: tExisting.id,
              projectId: project.id,
              title: tExisting.title,
              description: null,
              category: 'reading',
              cognitiveLoad: 2,
              estimatedMinutes: 25,
              calibratedMinutes: 35,
              priority: 'high',
              deadline: null,
              dependsOnTempIds: [],
            },
            {
              tempId: 'new-1',
              existingTaskId: null,
              projectId: project.id,
              title: 'Task mới 1',
              description: null,
              category: 'coding',
              cognitiveLoad: 3,
              estimatedMinutes: 30,
              calibratedMinutes: 40,
              priority: 'high',
              deadline: null,
              dependsOnTempIds: ['existing-1'],
            },
            {
              tempId: 'new-2',
              existingTaskId: null,
              projectId: project.id,
              title: 'Task mới 2',
              description: null,
              category: 'writing',
              cognitiveLoad: 2,
              estimatedMinutes: 25,
              calibratedMinutes: 25,
              priority: 'medium',
              deadline: null,
              dependsOnTempIds: ['existing-1', 'new-1'],
            },
          ],
          scheduleBlocksToReplace: [
            {
              taskTempId: 'existing-1',
              existingTaskId: tExisting.id,
              title: tExisting.title,
              startAt: '2026-12-10T08:00:00.000Z',
              endAt: '2026-12-10T08:30:00.000Z',
              rationale: 'Trước họp cố định',
            },
            {
              taskTempId: 'new-1',
              existingTaskId: null,
              title: 'Task mới 1',
              startAt: '2026-12-10T09:00:00.000Z',
              endAt: '2026-12-10T09:40:00.000Z',
              rationale: 'Sau khi đọc xong',
            },
            {
              taskTempId: 'new-2',
              existingTaskId: null,
              title: 'Task mới 2',
              startAt: '2026-12-10T09:45:00.000Z',
              endAt: '2026-12-10T10:10:00.000Z',
              rationale: 'Viết tổng kết',
            },
          ],
          pomodoroAdvice: {
            recommendedWorkMinutes: 30,
            recommendedBreakMinutes: 5,
            note: 'Phù hợp',
          },
          criticPassed: true,
          criticViolationsFixed: 0,
        },
        trace: buildTrace(),
      };

      const pendingCs = await gateway.proposePlan(
        owner.id,
        {
          projectId: project.id,
          userPrompt: 'Lập lịch sáng nay',
          horizonStart: HORIZON_START,
          horizonEnd: HORIZON_END,
        },
        [],
      );
      assert.equal(pendingCs.status, 'pending');

      // 3. Approve happy path
      const appliedCs = await gateway.approveChangeSet(owner.id, pendingCs.id);
      assert.equal(appliedCs.status, 'applied');

      const tasksAfterApprove = await projects.listTasks(owner.id, project.id);
      assert.equal(tasksAfterApprove.length, 3);
      const updatedExisting = tasksAfterApprove.find(t => t.id === tExisting.id)!;
      const newTask1 = tasksAfterApprove.find(t => t.title === 'Task mới 1')!;
      const newTask2 = tasksAfterApprove.find(t => t.title === 'Task mới 2')!;
      assert.equal(updatedExisting.calibratedMinutes, 35);
      assert.equal(updatedExisting.priority, 'high');
      assert.deepEqual(newTask1.dependsOnTaskIds, [tExisting.id]);
      assert.deepEqual(newTask2.dependsOnTaskIds.sort(), [tExisting.id, newTask1.id].sort());

      const blocksAfterApprove = await projects.listScheduleBlocks(owner.id);
      assert.ok(blocksAfterApprove.some(b => b.id === lockedBlock.id), 'locked block must remain');
      assert.ok(blocksAfterApprove.some(b => b.id === outOfHorizonBlock.id), 'out-of-horizon block must remain');
      assert.ok(!blocksAfterApprove.some(b => b.id === unlockedOldBlock.id), 'old unlocked block must be replaced');
      assert.equal(blocksAfterApprove.filter(b => b.source === 'cpsat').length, 3);

      // Duplicate approve must conflict (409)
      await assert.rejects(
        () => gateway.approveChangeSet(owner.id, pendingCs.id),
        AgentChangeSetConflictError,
      );

      // 4. Undo must restore exact previous state
      const undoneCs = await gateway.undoChangeSet(owner.id, pendingCs.id);
      assert.equal(undoneCs.status, 'undone');

      const tasksAfterUndo = await projects.listTasks(owner.id, project.id);
      assert.equal(tasksAfterUndo.length, 1);
      assert.equal(tasksAfterUndo[0].id, tExisting.id);
      assert.equal(tasksAfterUndo[0].calibratedMinutes, null);
      assert.equal(tasksAfterUndo[0].priority, 'low');
      assert.deepEqual(tasksAfterUndo[0].dependsOnTaskIds, []);

      const blocksAfterUndo = await projects.listScheduleBlocks(owner.id);
      assert.ok(blocksAfterUndo.some(b => b.id === lockedBlock.id));
      assert.ok(blocksAfterUndo.some(b => b.id === outOfHorizonBlock.id));
      assert.ok(blocksAfterUndo.some(b => b.id === unlockedOldBlock.id), 'old unlocked block must be restored');
      assert.equal(blocksAfterUndo.filter(b => b.source === 'cpsat').length, 0);

      // Duplicate undo must conflict (409)
      await assert.rejects(
        () => gateway.undoChangeSet(owner.id, pendingCs.id),
        AgentChangeSetConflictError,
      );

      // 5. Atomic rollback check on concurrent DAG cycle during approve
      const taskA = await projects.createTask(owner.id, {
        projectId: project.id,
        title: 'Task A',
        category: 'coding',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        priority: 'medium',
        dependsOnTaskIds: [],
      });
      const taskB = await projects.createTask(owner.id, {
        projectId: project.id,
        title: 'Task B',
        category: 'coding',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        priority: 'medium',
        dependsOnTaskIds: [],
      });

      queuedPlan = {
        plan: {
          summaryMarkdown: '### Plan A phụ thuộc B',
          tasksToUpsert: [
            {
              tempId: 'a',
              existingTaskId: taskA.id,
              projectId: project.id,
              title: 'Task A',
              description: null,
              category: 'coding',
              cognitiveLoad: 2,
              estimatedMinutes: 25,
              calibratedMinutes: 30,
              priority: 'medium',
              deadline: null,
              dependsOnTempIds: ['b'],
            },
            {
              tempId: 'b',
              existingTaskId: taskB.id,
              projectId: project.id,
              title: 'Task B',
              description: null,
              category: 'coding',
              cognitiveLoad: 2,
              estimatedMinutes: 25,
              calibratedMinutes: 30,
              priority: 'medium',
              deadline: null,
              dependsOnTempIds: [],
            },
            {
              tempId: 'orphan-check',
              existingTaskId: null,
              projectId: project.id,
              title: 'Task Không Được Tồn Tại Nếu Rollback',
              description: null,
              category: 'admin',
              cognitiveLoad: 1,
              estimatedMinutes: 15,
              calibratedMinutes: 15,
              priority: 'low',
              deadline: null,
              dependsOnTempIds: [],
            },
          ],
          scheduleBlocksToReplace: [
            {
              taskTempId: 'orphan-check',
              existingTaskId: null,
              title: 'Block Không Được Tồn Tại Nếu Rollback',
              startAt: '2026-12-10T10:00:00.000Z',
              endAt: '2026-12-10T10:15:00.000Z',
              rationale: 'Phải rollback cùng transaction.',
            },
          ],
          pomodoroAdvice: { recommendedWorkMinutes: 25, recommendedBreakMinutes: 5, note: 'Ok' },
          criticPassed: true,
          criticViolationsFixed: 0,
        },
        trace: buildTrace(),
      };

      const cyclicCs = await gateway.proposePlan(
        owner.id,
        {
          projectId: project.id,
          userPrompt: 'Tạo A phụ thuộc B',
          horizonStart: HORIZON_START,
          horizonEnd: HORIZON_END,
        },
        [],
      );

      // Concurrent user edit makes B depend on A
      await projects.updateTask(owner.id, taskB.id, { dependsOnTaskIds: [taskA.id] });

      await assert.rejects(
        () => gateway.approveChangeSet(owner.id, cyclicCs.id),
        CyclicTaskDependencyError,
      );

      const tasksAfterRollback = await db.select().from(tasks).where(eq(tasks.accountId, owner.id));
      assert.ok(
        !tasksAfterRollback.some(t => t.title === 'Task Không Được Tồn Tại Nếu Rollback'),
        'new task must roll back atomically',
      );
      const revertedA = tasksAfterRollback.find(t => t.id === taskA.id)!;
      assert.equal(revertedA.calibratedMinutes, null, 'taskA update must roll back atomically');

      const blocksAfterRollback = await db.select().from(scheduleBlocks).where(eq(scheduleBlocks.accountId, owner.id));
      assert.ok(blocksAfterRollback.some(b => b.id === unlockedOldBlock.id), 'deleted unlocked block must roll back');
      assert.equal(blocksAfterRollback.filter(b => b.source === 'cpsat').length, 0);

      const allCs = await gateway.listChangeSets(owner.id);
      assert.equal(allCs.find(cs => cs.id === cyclicCs.id)?.status, 'pending');
    } finally {
      await client.query('SET search_path TO public');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      client.release();
      await pool.end();
    }
  },
);
