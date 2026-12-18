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
  'PostgreSQL migration 0015, idempotent Chess SocraticSeeder, and repository CRUD work end-to-end',
  { skip: !process.env.PYNEATH_TEST_DATABASE_URL },
  async () => {
    const pool = new Pool({
      connectionString: process.env.PYNEATH_TEST_DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 3000,
    });
    const client = await pool.connect();
    const schema = `chess_socratic_test_${randomBytes(8).toString('hex')}`;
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

      const skills = await socraticRepo.listSkills();
      const edges = await socraticRepo.listSkillEdges();
      const misconceptions = await socraticRepo.listMisconceptions();
      const puzzles = await socraticRepo.listPuzzles();
      const students = await accountRepo.listAccountsByRole('student');
      const instructors = await accountRepo.listAccountsByRole('instructor');

      assert.equal(skills.length, 16);
      assert.equal(edges.length, 22);
      assert.equal(misconceptions.length, 16);
      assert.ok(puzzles.length >= 24);
      assert.ok(students.some(s => s.email === 'student@pyneath.edu'));
      assert.equal(students.filter(s => /^learner\d+@pyneath\.edu$/.test(s.email)).length, 8);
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

      // Profile + diagnostic + dashboard
      const profile = await service.getLearnerProfile(demoStudent.id);
      assert.equal(profile.accountId, demoStudent.id);

      const session = await service.createSession(demoStudent, {
        mode: 'puzzle',
        puzzleId: 'puzzle_hanging_01',
        language: 'vi',
      });
      assert.equal('solutionMovesUci' in session.puzzle!, false);
      assert.equal('solutionSan' in session.puzzle!, false);

      const moveResult = await service.submitMove(demoStudent, session.id, {
        from: 'e1',
        to: 'e4',
      });
      assert.equal(moveResult.turn.isSolved, true);
      assert.equal(moveResult.session.status, 'solved');

      // Practice game with nullable puzzleId
      const practiceSession = await service.createSession(demoStudent, {
        mode: 'practice_game',
        botElo: 1000,
        playerColor: 'b',
        language: 'en',
      });
      assert.equal(practiceSession.puzzle, null);
      assert.equal(practiceSession.pgnMoves.length, 1);

      const overview = await service.getCoachOverview(demoInstructor);
      assert.equal(overview.skills.length, 16);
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
