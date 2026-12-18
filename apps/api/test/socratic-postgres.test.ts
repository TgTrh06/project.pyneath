import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { DatabaseService } from '../src/platform/database/database.service';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { DrizzleAccountRepository } from '../src/modules/identity/infrastructure/account.repository';
import { DrizzleSocraticRepository } from '../src/modules/socratic/infrastructure/socratic.repository';
import { SocraticSeeder } from '../src/modules/socratic/infrastructure/socratic.seed';
import { SocraticService } from '../src/modules/socratic/application/socratic.service';
import { HttpSocraticAgentClient } from '../src/modules/socratic/infrastructure/socratic-agent.client';
import { readApiConfig } from '../src/platform/config/api-config';

test(
  'PostgreSQL migration 0014, idempotent SocraticSeeder, and repository CRUD work end-to-end',
  { skip: !process.env.PYNEATH_TEST_DATABASE_URL },
  async () => {
    const pool = new Pool({
      connectionString: process.env.PYNEATH_TEST_DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 3000,
    });
    const client = await pool.connect();
    const schema = `socratic_test_${randomBytes(8).toString('hex')}`;
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      const folder = resolve(__dirname, '../../drizzle');
      for (const file of readdirSync(folder).filter(f => f.endsWith('.sql')).sort()) {
        const migration = readFileSync(resolve(folder, file), 'utf8').replaceAll('"public"', `"${schema}"`);
        await client.query(migration);
      }

      const db = drizzle(client);
      const database = { db, isReachable: async () => true } as unknown as DatabaseService;
      const transactions = new PostgresUnitOfWork(database);
      const accountRepo = new DrizzleAccountRepository(transactions);
      const socraticRepo = new DrizzleSocraticRepository(transactions);
      const seeder = new SocraticSeeder(database, accountRepo);

      // Idempotent seeding twice
      await seeder.onModuleInit();
      await seeder.seed();

      const concepts = await socraticRepo.listConcepts();
      const edges = await socraticRepo.listConceptEdges();
      const misconceptions = await socraticRepo.listMisconceptions();
      const problems = await socraticRepo.listProblems();
      const students = await accountRepo.listAccountsByRole('student');
      const instructors = await accountRepo.listAccountsByRole('instructor');

      assert.equal(concepts.length, 18);
      assert.equal(edges.length, 23);
      assert.ok(misconceptions.length >= 18);
      assert.ok(problems.length >= 24);
      assert.ok(students.some(s => s.email === 'student@pyneath.edu'));
      assert.ok(students.filter(s => s.email.startsWith('learner')).length === 8);
      assert.ok(instructors.some(i => i.email === 'instructor@pyneath.edu'));

      const demoStudent = students.find(s => s.email === 'student@pyneath.edu')!;
      const demoInstructor = instructors.find(i => i.email === 'instructor@pyneath.edu')!;

      const service = new SocraticService(
        socraticRepo,
        new HttpSocraticAgentClient(readApiConfig({})),
        { emitSessionUpdated: () => undefined, emitMasteryUpdated: () => undefined },
        accountRepo,
        transactions,
        { now: () => new Date() },
      );

      const session = await service.createSession(demoStudent, {
        problemId: 'prob_alg_linear_01',
        language: 'vi',
      });
      assert.equal('canonicalAnswer' in session.problem, false);
      assert.equal('solutionSteps' in session.problem, false);

      const turnResult = await service.submitTurn(demoStudent, session.id, {
        message: 'x = 12',
      });
      assert.equal(turnResult.turn.isSolved, true);
      assert.equal(turnResult.session.status, 'solved');

      const overview = await service.getInstructorOverview(demoInstructor);
      assert.equal(overview.concepts.length, 18);
      assert.ok(overview.learners.length >= 9);
      assert.ok(overview.misconceptionStats.length > 0);
      assert.ok(overview.recentAudits.length > 0);

      const note = await service.addHitlNote(demoInstructor, session.id, {
        note: 'Verified in Postgres integration test.',
      });
      assert.equal(note.instructorEmail, 'instructor@pyneath.edu');
    } finally {
      await client.query('SET search_path TO public');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      client.release();
      await pool.end();
    }
  },
);
