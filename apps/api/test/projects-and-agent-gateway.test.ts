import 'reflect-metadata';
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import {
  agentHealthSchema,
  agentPlanResponseSchema,
  agentWorkspaceSnapshotSchema,
  type AgentChangeSet,
  type AgentTraceEvent,
  type CreateTaskNode,
  type Project,
  type TaskNode,
  type UpdateTaskNode,
} from '@pyneath/contracts';
import type { TransactionContext, UnitOfWork } from '../src/shared/kernel/unit-of-work';
import { AgentGatewayService } from '../src/modules/agent-gateway/application/agent-gateway.service';
import { redactPiiText } from '../src/modules/agent-gateway/domain/pii-redactor';
import { HttpAgentComputeClient } from '../src/modules/agent-gateway/infrastructure/http-agent-compute.client';
import { CyclicTaskDependencyError, assertAcyclicTaskGraph } from '../src/modules/projects/domain/dag-validation';
import { ProjectsNotFoundError, ProjectsService } from '../src/modules/projects/application/projects.service';
import type { ProjectsRepositoryPort } from '../src/modules/projects/application/projects.ports';

test('assertAcyclicTaskGraph accepts diamond DAGs and rejects self-loops and multi-hop cycles', () => {
  assertAcyclicTaskGraph([
    { taskId: 'b', dependsOnTaskId: 'a' },
    { taskId: 'c', dependsOnTaskId: 'a' },
    { taskId: 'd', dependsOnTaskId: 'b' },
    { taskId: 'd', dependsOnTaskId: 'c' },
  ]);

  assert.throws(() => assertAcyclicTaskGraph([{ taskId: 'a', dependsOnTaskId: 'a' }]), CyclicTaskDependencyError);
  assert.throws(
    () =>
      assertAcyclicTaskGraph([
        { taskId: 'a', dependsOnTaskId: 'b' },
        { taskId: 'b', dependsOnTaskId: 'c' },
        { taskId: 'c', dependsOnTaskId: 'a' },
      ]),
    CyclicTaskDependencyError,
  );
});

test('ProjectsService enforces project ownership and DAG acyclicity when updating task dependencies', async () => {
  const project: Project = {
    id: '00000000-0000-4000-8000-000000000010',
    title: 'Khóa luận',
    goal: 'Hoàn thành Tuần 1',
    deadline: null,
    status: 'active',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };
  const taskA = '00000000-0000-4000-8000-000000000101';
  const taskB = '00000000-0000-4000-8000-000000000102';
  const storedTasks = new Map<string, TaskNode>([
    [
      taskA,
      {
        id: taskA,
        projectId: project.id,
        title: 'Task A',
        description: null,
        category: 'coding',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        calibratedMinutes: null,
        priority: 'medium',
        status: 'todo',
        deadline: null,
        dependsOnTaskIds: [],
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    [
      taskB,
      {
        id: taskB,
        projectId: project.id,
        title: 'Task B',
        description: null,
        category: 'coding',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        calibratedMinutes: null,
        priority: 'medium',
        status: 'todo',
        deadline: null,
        dependsOnTaskIds: [taskA],
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ],
  ]);

  const repo: ProjectsRepositoryPort = {
    listProjects: async () => [project],
    findProject: async (_acc, id) => (id === project.id ? project : null),
    createProject: async () => project,
    updateProject: async () => null,
    removeProject: async () => false,
    listTasks: async () => Array.from(storedTasks.values()),
    findTask: async (_acc, id) => storedTasks.get(id) ?? null,
    listAllDependencies: async () => [
      { taskId: taskB, dependsOnTaskId: taskA },
    ],
    countOwnedTasks: async (_acc, ids) => ids.filter(id => storedTasks.has(id)).length,
    createTask: async (_acc, input: CreateTaskNode) => ({
      ...storedTasks.get(taskA)!,
      id: '00000000-0000-4000-8000-000000000103',
      title: input.title,
      dependsOnTaskIds: input.dependsOnTaskIds ?? [],
    }),
    updateTask: async (_acc, id, input: UpdateTaskNode) => {
      const curr = storedTasks.get(id);
      return curr ? { ...curr, ...input } : null;
    },
    removeTask: async () => false,
    listScheduleBlocks: async () => [],
    createScheduleBlock: async () => {
      throw new Error('unused');
    },
    removeScheduleBlock: async () => false,
    listHabitSlots: async () => [],
    upsertHabitSlot: async () => null,
    listTelemetry: async () => [],
    recordTelemetry: async () => {
      throw new Error('unused');
    },
    applyAgentPlan: async () => ({
      createdTaskIds: [],
      updatedTasksBefore: [],
      deletedScheduleBlocks: [],
      createdScheduleBlockIds: [],
    }),
    revertAgentPlan: async () => {},
  };

  const service = new ProjectsService(repo);
  await assert.rejects(
    () => service.updateTask('owner', taskA, { dependsOnTaskIds: [taskB] }),
    CyclicTaskDependencyError,
  );
  await assert.rejects(
    () =>
      service.createTask('owner', {
        projectId: '00000000-0000-4000-8000-000000000999',
        title: 'Missing project',
        category: 'coding',
        cognitiveLoad: 2,
        estimatedMinutes: 25,
        priority: 'medium',
        dependsOnTaskIds: [],
      }),
    ProjectsNotFoundError,
  );
});

test('HttpAgentComputeClient and AgentGatewayService validate cross-service Zod contracts and secret forwarding', async () => {
  let receivedSecret: string | undefined;
  let receivedSnapshot: unknown;

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          service: 'pyneath-agent-service',
          contractVersion: '1.0.0',
          capabilities: ['state_graph_stub'],
        }),
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/internal/v1/plan') {
      receivedSecret = req.headers['x-agent-internal-secret'] as string | undefined;
      let raw = '';
      for await (const chunk of req) raw += chunk;
      receivedSnapshot = JSON.parse(raw);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          plan: {
            summaryMarkdown: '### Kế hoạch Tuần 1\n- Hoàn thành khung dịch vụ.',
            tasksToUpsert: [
              {
                tempId: 'task-1',
                existingTaskId: null,
                projectId: '00000000-0000-4000-8000-000000000010',
                title: 'Bước đầu',
                description: null,
                category: 'deep_work',
                cognitiveLoad: 2,
                estimatedMinutes: 25,
                calibratedMinutes: 25,
                priority: 'medium',
                deadline: null,
                dependsOnTempIds: [],
              },
            ],
            scheduleBlocksToReplace: [
              {
                taskTempId: 'task-1',
                existingTaskId: null,
                title: 'Bước đầu',
                startAt: '2026-12-10T08:00:00Z',
                endAt: '2026-12-10T08:25:00Z',
                rationale: 'Nằm trong horizon.',
              },
            ],
            pomodoroAdvice: {
              recommendedWorkMinutes: 25,
              recommendedBreakMinutes: 5,
              note: 'Bắt đầu ngay.',
            },
            criticPassed: true,
            criticViolationsFixed: 0,
          },
          trace: [
            {
              node: 'supervisor',
              status: 'completed',
              summary: 'Phân tuyến hoàn tất',
              loopIteration: 1,
              durationMs: 2,
              timestamp: '2026-12-10T08:00:00Z',
            },
          ],
        }),
      );
      return;
    }

      if (req.method === 'POST' && req.url === '/internal/v1/plan/stream') {
        receivedSecret = req.headers['x-agent-internal-secret'] as string | undefined;
        let raw = '';
        for await (const chunk of req) raw += chunk;
        receivedSnapshot = JSON.parse(raw);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        });
        const trace1: AgentTraceEvent = {
          node: 'supervisor',
          status: 'completed',
          summary: 'Phân tuyến SSE',
          loopIteration: 1,
          durationMs: 2,
          timestamp: '2026-12-10T08:00:00Z',
        };
        const trace2: AgentTraceEvent = {
          node: 'critic_verifier',
          status: 'completed',
          summary: 'Kiểm chứng SSE thành công',
          loopIteration: 1,
          durationMs: 3,
          timestamp: '2026-12-10T08:00:01Z',
        };
        res.write(`event: trace\ndata: ${JSON.stringify(trace1)}\n\n`);
        res.write(`event: trace\ndata: ${JSON.stringify(trace2)}\n\n`);
        res.write(
          `event: plan_complete\ndata: ${JSON.stringify({
            plan: {
              summaryMarkdown: '### Kế hoạch Stream\n- Kiểm tra SSE.',
              tasksToUpsert: [],
              scheduleBlocksToReplace: [],
              pomodoroAdvice: {
                recommendedWorkMinutes: 25,
                recommendedBreakMinutes: 5,
                note: 'Tốt.',
              },
              criticPassed: true,
              criticViolationsFixed: 0,
            },
            trace: [trace1, trace2],
          })}\n\n`,
        );
        res.end();
        return;
      }

      res.writeHead(404).end();
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  try {
    const client = new HttpAgentComputeClient({
      baseUrl: `http://127.0.0.1:${address.port}`,
      secret: 'test-internal-secret-value',
      timeoutMs: 5000,
    });

    const mockProjects = {
      listProjects: async () => [],
      createProject: async () => { throw new Error('unused'); },
      updateProject: async () => { throw new Error('unused'); },
      removeProject: async () => {},
      listTasks: async () => [],
      createTask: async () => { throw new Error('unused'); },
      updateTask: async () => { throw new Error('unused'); },
      removeTask: async () => {},
      listScheduleBlocks: async () => [],
      createScheduleBlock: async () => { throw new Error('unused'); },
      removeScheduleBlock: async () => {},
      listHabitSlots: async () => [],
      upsertHabitSlot: async () => { throw new Error('unused'); },
      listTelemetry: async () => [],
      recordTelemetry: async () => { throw new Error('unused'); },
      applyAgentPlan: async () => ({
        createdTaskIds: [],
        updatedTasksBefore: [],
        deletedScheduleBlocks: [],
        createdScheduleBlockIds: [],
      }),
      revertAgentPlan: async () => {},
    };

    const noopUnitOfWork: UnitOfWork = {
      run: work => work(Object.freeze({}) as TransactionContext),
    };

    const changesets: AgentChangeSet[] = [];
    const gateway = new AgentGatewayService(
      mockProjects,
      client,
      {
        list: async () => changesets,
        findForUpdate: async (_acc, id) => {
          const found = changesets.find(item => item.id === id);
          return found
            ? {
                changeset: found,
                horizonStart: '2026-12-10T08:00:00Z',
                horizonEnd: '2026-12-10T12:00:00Z',
                appliedReceipt: null,
              }
            : null;
        },
        create: async input => {
          const record: AgentChangeSet = {
            id: '00000000-0000-4000-8000-000000000501',
            projectId: input.projectId,
            userPrompt: input.userPrompt,
            status: 'pending',
            plan: input.response.plan,
            trace: input.response.trace,
            createdAt: '2026-12-10T08:00:00.000Z',
            updatedAt: '2026-12-10T08:00:00.000Z',
          };
          changesets.push(record);
          return record;
        },
        markApplied: async () => {
          throw new Error('unused');
        },
        markUndone: async () => {
          throw new Error('unused');
        },
      },
      noopUnitOfWork,
    );

    const health = agentHealthSchema.parse(await gateway.health());
    assert.equal(health.service, 'pyneath-agent-service');

    const created = await gateway.proposePlan(
      '00000000-0000-4000-8000-000000000001',
      {
        projectId: null,
        userPrompt: 'Lập kế hoạch Tuần 1',
        horizonStart: '2026-12-10T08:00:00Z',
        horizonEnd: '2026-12-10T12:00:00Z',
      },
      [],
    );

    assert.equal(receivedSecret, 'test-internal-secret-value');
    assert.ok(agentWorkspaceSnapshotSchema.safeParse(receivedSnapshot).success);
    assert.ok(agentPlanResponseSchema.safeParse({ plan: created.plan, trace: created.trace }).success);
    assert.equal(created.status, 'pending');

    const streamedEvents: AgentTraceEvent[] = [];
    const streamed = await gateway.streamPlan(
      '00000000-0000-4000-8000-000000000001',
      {
        projectId: null,
        userPrompt: 'Lập kế hoạch Stream SSE',
        horizonStart: '2026-12-10T08:00:00Z',
        horizonEnd: '2026-12-10T12:00:00Z',
      },
      [],
      event => {
        streamedEvents.push(event);
      },
    );
    assert.deepEqual(streamedEvents.map(e => e.node), ['supervisor', 'critic_verifier']);
    assert.equal(streamed.status, 'pending');
    assert.equal(streamed.trace.length, 2);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('redactPiiText and AgentGatewayService scrub sensitive PII before sending to external compute client', async () => {
  const sampleId = '00000000-0000-4000-8000-000000000101';
  const rawPrompt = `Gửi email cho minh.nguyen@example.com hoặc gọi 0912345678 / +84 987 654 321, CCCD 079123456789, thẻ 4111-1111-1111-1111, khóa sk-testsecretkey123456 lúc 14:30 cho task ${sampleId} ngày 2026-12-16T08:00:00Z`;
  const { sanitized, redactedCount } = redactPiiText(rawPrompt);

  assert.equal(redactedCount, 6);
  assert.ok(!sanitized.includes('minh.nguyen@example.com'));
  assert.ok(!sanitized.includes('0912345678'));
  assert.ok(!sanitized.includes('987 654 321'));
  assert.ok(!sanitized.includes('079123456789'));
  assert.ok(!sanitized.includes('4111-1111-1111-1111'));
  assert.ok(!sanitized.includes('sk-testsecretkey123456'));
  assert.ok(sanitized.includes('[EMAIL_ẨN]'));
  assert.ok(sanitized.includes('[SĐT_ẨN]'));
  assert.ok(sanitized.includes('[CCCD_ẨN]'));
  assert.ok(sanitized.includes('[THẺ_ẨN]'));
  assert.ok(sanitized.includes('[TOKEN_ẨN]'));
  assert.ok(sanitized.includes(sampleId));
  assert.ok(sanitized.includes('14:30'));
  assert.ok(sanitized.includes('2026-12-16T08:00:00Z'));

  let forwardedSnapshotPrompt = '';
  let forwardedTaskTitle = '';

  const projectsAccess = {
    listProjects: async () => [
      {
        id: '00000000-0000-4000-8000-000000000010',
        title: 'Kế hoạch cá nhân',
        goal: null,
        deadline: null,
        status: 'active' as const,
        createdAt: '2026-12-10T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ],
    createProject: async () => { throw new Error('unused'); },
    updateProject: async () => { throw new Error('unused'); },
    removeProject: async () => {},
    listTasks: async () => [
      {
        id: sampleId,
        projectId: '00000000-0000-4000-8000-000000000010',
        title: 'Gọi 0912345678 xác nhận lịch',
        description: null,
        category: 'admin' as const,
        cognitiveLoad: 1 as const,
        estimatedMinutes: 15,
        calibratedMinutes: null,
        priority: 'medium' as const,
        status: 'todo' as const,
        deadline: null,
        dependsOnTaskIds: [],
        createdAt: '2026-12-10T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ],
    createTask: async () => { throw new Error('unused'); },
    updateTask: async () => { throw new Error('unused'); },
    removeTask: async () => {},
    listScheduleBlocks: async () => [],
    createScheduleBlock: async () => { throw new Error('unused'); },
    removeScheduleBlock: async () => {},
    listHabitSlots: async () => [],
    upsertHabitSlot: async () => { throw new Error('unused'); },
    listTelemetry: async () => [],
    recordTelemetry: async () => { throw new Error('unused'); },
    applyAgentPlan: async () => ({
      createdTaskIds: [],
      updatedTasksBefore: [],
      deletedScheduleBlocks: [],
      createdScheduleBlockIds: [],
    }),
    revertAgentPlan: async () => {},
  };

  const gateway = new AgentGatewayService(
    projectsAccess,
    {
      health: async () => ({
        status: 'ok',
        service: 'pyneath-agent-service',
        contractVersion: '1.0.0',
        capabilities: [],
      }),
      proposePlan: async snapshot => {
        forwardedSnapshotPrompt = snapshot.userPrompt;
        forwardedTaskTitle = snapshot.tasks[0]?.title ?? '';
        return {
          plan: {
            summaryMarkdown: '### Kế hoạch\n- Đã sắp xếp gọn.',
            tasksToUpsert: [],
            scheduleBlocksToReplace: [],
            pomodoroAdvice: { recommendedWorkMinutes: 25, recommendedBreakMinutes: 5, note: 'Nhịp vừa sức' },
            criticPassed: true,
            criticViolationsFixed: 0,
          },
          trace: [],
        };
      },
      streamPlan: async () => {
        throw new Error('unused');
      },
    },
    {
      list: async () => [],
      findForUpdate: async () => null,
      create: async input => ({
        id: '00000000-0000-4000-8000-000000000599',
        projectId: input.projectId,
        userPrompt: input.userPrompt,
        status: 'pending',
        plan: input.response.plan,
        trace: input.response.trace,
        createdAt: '2026-12-10T08:00:00Z',
        updatedAt: '2026-12-10T08:00:00Z',
      }),
      markApplied: async () => {
        throw new Error('unused');
      },
      markUndone: async () => {
        throw new Error('unused');
      },
    },
    { run: work => work(Object.freeze({}) as TransactionContext) },
  );

  const created = await gateway.proposePlan(
    '00000000-0000-4000-8000-000000000001',
    {
      projectId: null,
      userPrompt: 'Gửi an.le@pyneath.vn rồi họp lúc 15:00',
      horizonStart: '2026-12-10T08:00:00Z',
      horizonEnd: '2026-12-10T12:00:00Z',
    },
    [],
  );

  assert.equal(forwardedSnapshotPrompt, 'Gửi [EMAIL_ẨN] rồi họp lúc 15:00');
  assert.equal(forwardedTaskTitle, 'Gọi [SĐT_ẨN] xác nhận lịch');
  assert.equal(created.userPrompt, 'Gửi [EMAIL_ẨN] rồi họp lúc 15:00');
});
