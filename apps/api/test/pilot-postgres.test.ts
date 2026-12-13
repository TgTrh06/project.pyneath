import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import {
  agentPlanResponseSchema,
  type AgentPlanResponse,
  type AgentWorkspaceSnapshot,
} from '@pyneath/contracts';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import { ProjectsService } from '../src/modules/projects/application/projects.service';
import { DrizzleProjectsRepository } from '../src/modules/projects/infrastructure/projects.repository';
import { HabitsService } from '../src/modules/habits/application/habits.service';
import { DrizzleHabitsRepository } from '../src/modules/habits/infrastructure/habits.repository';
import { RagService } from '../src/modules/rag/application/rag.service';
import { DrizzleRagRepository } from '../src/modules/rag/infrastructure/rag.repository';
import type { ChatLlmPort, DocumentParserPort, EmbeddingProviderPort } from '../src/modules/rag/application/rag.ports';
import { AgentGatewayService } from '../src/modules/agent-gateway/application/agent-gateway.service';
import { DrizzleAgentChangeSetRepository } from '../src/modules/agent-gateway/infrastructure/agent-changeset.repository';
import type { AgentComputeClientPort } from '../src/modules/agent-gateway/application/agent-gateway.ports';
import { PilotService } from '../src/modules/pilot/application/pilot.service';
import { DrizzlePilotRepository } from '../src/modules/pilot/infrastructure/pilot.repository';
import type { DatabaseService } from '../src/platform/database/database.service';
import { transactionsFor } from './helpers/module-fixtures';

test(
  'PilotService seeds demo workspace idempotently, computes SUS/NASA-TLX scores, and exports anonymized rows',
  { skip: !process.env.PYNEATH_TEST_DATABASE_URL },
  async () => {
    const schema = `pilot_tx_${randomBytes(8).toString('hex')}`;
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
        .values({ email: 'pilot-owner@fixture.test', passwordHash: 'fixture' })
        .returning();

      const projects = new ProjectsService(new DrizzleProjectsRepository(uow));
      const habits = new HabitsService(new DrizzleHabitsRepository(uow));
      const embedding: EmbeddingProviderPort = { embed: async texts => texts.map(() => null) };
      const llm: ChatLlmPort = { synthesize: async () => ({ content: 'ok', suggestedActions: [] }) };
      const parser: DocumentParserPort = { extract: async (_f, buf) => ({ text: buf.toString('utf8'), mimeType: 'text/plain' }) };
      const rag = new RagService(new DrizzleRagRepository(uow), embedding, llm, parser);

      const dummyPlan: AgentPlanResponse = agentPlanResponseSchema.parse({
        plan: {
          summaryMarkdown: 'OK',
          tasksToUpsert: [],
          scheduleBlocksToReplace: [],
          pomodoroAdvice: { recommendedWorkMinutes: 25, recommendedBreakMinutes: 5, note: 'OK' },
          criticPassed: true,
          criticViolationsFixed: 0,
        },
        trace: [],
      });
      const computeClient: AgentComputeClientPort = {
        health: async () => ({ status: 'ok', service: 'pyneath-agent-service', contractVersion: '1.0.0', capabilities: ['langgraph_state_graph'] }),
        proposePlan: async (_snapshot: AgentWorkspaceSnapshot) => dummyPlan,
        streamPlan: async (_snapshot: AgentWorkspaceSnapshot) => dummyPlan,
      };
      const agentGateway = new AgentGatewayService(
        projects,
        computeClient,
        new DrizzleAgentChangeSetRepository(uow),
        uow,
      );

      const pilot = new PilotService(new DrizzlePilotRepository(database), projects, habits, rag, agentGateway);

      const firstSeed = await pilot.seedDemoWorkspace(owner.id);
      assert.equal(firstSeed.alreadySeeded, false);
      assert.equal(firstSeed.projectTitle, 'Phát triển sản phẩm Q1');
      assert.equal(firstSeed.createdTasks, 10);
      assert.equal(firstSeed.createdRagDocuments, 2);
      assert.equal(firstSeed.createdHabits, 2);
      assert.equal(firstSeed.createdTelemetrySessions, 28);

      const secondSeed = await pilot.seedDemoWorkspace(owner.id);
      assert.equal(secondSeed.alreadySeeded, true);
      assert.equal(secondSeed.projectId, firstSeed.projectId);
      assert.equal((await projects.listProjects(owner.id)).length, 3);
      assert.equal((await projects.listTasks(owner.id, firstSeed.projectId)).length, 5);
      assert.equal((await projects.listTasks(owner.id)).length, 10);
      assert.equal((await projects.listHabitSlots(owner.id)).length, 2);
      assert.equal((await projects.listScheduleBlocks(owner.id)).length, 3);
      const seededHabits = await habits.list(owner.id, new Date().toISOString().slice(0, 10));
      assert.equal(seededHabits.length, 2);
      assert.ok(seededHabits.every(h => h.recentDates.length > 14));

      const saved = await pilot.submitEvaluation(owner.id, {
        role: 'student',
        susAnswers: [5, 1, 5, 1, 5, 1, 5, 1, 5, 1],
        nasaTlx: {
          mentalDemand: 30,
          physicalDemand: 10,
          temporalDemand: 20,
          performance: 20,
          effort: 30,
          frustration: 10,
        },
        perceivedTimeSavedMinutes: 45,
        feedbackNote: 'Private feedback note should stay out of anonymized export',
      });

      assert.equal(saved.susScore, 100);
      assert.equal(saved.tlxWorkloadScore, 20);
      assert.match(saved.participantCode, /^P-[A-F0-9]{8}$/);
      assert.equal(saved.telemetry.completedPomodoros, 25);

      const exported = await pilot.exportAnonymizedDataset();
      assert.equal(exported.count, 1);
      const row = exported.rows[0] as Record<string, unknown>;
      assert.equal(row.participantCode, saved.participantCode);
      assert.equal(row.susScore, 100);
      assert.equal(Object.hasOwn(row, 'accountId'), false);
      assert.equal(Object.hasOwn(row, 'feedbackNote'), false);
      assert.equal(JSON.stringify(exported).includes('pilot-owner@fixture.test'), false);
    } finally {
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      client.release();
      await pool.end();
    }
  },
);
