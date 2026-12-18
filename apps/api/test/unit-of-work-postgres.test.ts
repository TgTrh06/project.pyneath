import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import type { DatabaseService } from '../src/platform/database/database.service';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { DrizzleProfileRepository } from '../src/modules/profile/infrastructure/profile.repository';
import { DrizzleWerewolfRepository } from '../src/modules/werewolf/infrastructure/werewolf.repository';

test('owner repositories roll back together and commit together on the same PostgreSQL transaction', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async () => {
  const schema = `uow_test_${randomBytes(8).toString('hex')}`;
  const setup = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  let pool: Pool | undefined;
  try {
    await setup.query(`CREATE SCHEMA "${schema}"`);
    await setup.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    for (const name of readdirSync(migrations).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
      await setup.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 2, options: `-c search_path=${schema}` });
    const db = drizzle(pool), accountId = randomUUID(), roomId = randomUUID();
    await db.insert(accounts).values({ id: accountId, email: 'uow@example.test', passwordHash: 'fixture' });
    const transactions = new PostgresUnitOfWork({ db } as unknown as DatabaseService);
    const profiles = new DrizzleProfileRepository(transactions);
    const werewolf = new DrizzleWerewolfRepository(transactions);
    const now = new Date().toISOString();

    const write = async (fail: boolean) => transactions.run(async context => {
      await profiles.save({ accountId, displayName: 'Fixture', timezone: 'UTC', updatedAt: new Date() }, context);
      await werewolf.createRoom({
        roomId,
        code: 'UOW001',
        title: 'Transactional Pine Room',
        hostAccountId: accountId,
        mode: 'human_ai_mix',
        status: 'lobby',
        phase: 'lobby',
        dayNumber: 0,
        version: 1,
        winner: null,
        maxPlayers: 6,
        roleSet: ['werewolf', 'werewolf', 'seer', 'guard', 'witch', 'villager'],
        seats: [],
        messages: [],
        threads: [],
        votes: [],
        gmNarration: null,
        seerInspections: {},
        guardLastProtectedSeatId: null,
        witchHealAvailable: true,
        witchPoisonAvailable: true,
        nightWolfVotes: {},
        nightSeerTarget: null,
        nightGuardTarget: null,
        nightWitchHealUsed: false,
        nightWitchPoisonTarget: null,
        nightWitchDecided: false,
        dayVoteSubmitted: {},
        hunterPendingSeatId: null,
        pendingPhaseAfterHunter: null,
        securityAudit: { blockedInjectionCount: 0, blockedLeakCount: 0 },
        createdAt: now,
        updatedAt: now,
      }, context);
      assert.ok(await profiles.get(accountId, context));
      if (fail) throw new Error('fixture failure after second owner write');
    });
    await assert.rejects(write(true), /fixture failure/);
    assert.equal(await profiles.get(accountId), null);
    assert.equal(await werewolf.findRoomById(roomId), undefined);
    await write(false);
    assert.equal((await profiles.get(accountId))?.displayName, 'Fixture');
    assert.equal((await werewolf.findRoomById(roomId))?.code, 'UOW001');
    // A second connection commits while the first holds a repeatable-read snapshot.
    await transactions.run(async context => {
      assert.equal((await profiles.get(accountId, context))?.displayName, 'Fixture');
      await profiles.save({ accountId, displayName: 'Updated elsewhere', timezone: 'UTC', updatedAt: new Date() });
      assert.equal((await profiles.get(accountId, context))?.displayName, 'Fixture');
    }, { isolationLevel: 'repeatable read' });
    assert.equal((await profiles.get(accountId))?.displayName, 'Updated elsewhere');
  } finally {
    await pool?.end();
    await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await setup.end();
  }
});
