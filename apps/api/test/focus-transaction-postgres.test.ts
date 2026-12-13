import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Subject } from 'rxjs';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import { focusSessions, sessionParticipants } from '../src/modules/focus/infrastructure/focus.schema';
import { FocusService } from '../src/modules/focus/application/focus.service';
import { DrizzleFocusRepository } from '../src/modules/focus/infrastructure/focus.repository';
import type { DatabaseService } from '../src/platform/database/database.service';
import type { Analytics } from '../src/modules/analytics/public-api';
import type { PresenceChange } from '../src/modules/focus/domain/focus';
import { createSeeds, transactionsFor } from './helpers/module-fixtures';

test('Focus shares rollback with Context Handover Seed and publishes after commit', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async () => {
  const schema = `focus_tx_${randomBytes(8).toString('hex')}`;
  const pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    for (const name of readdirSync(migrations).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
      await client.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    const db = drizzle(client), database = { db } as unknown as DatabaseService;
    const [owner] = await db.insert(accounts).values([{ email: 'owner@fixture.test', passwordHash: 'fixture' }]).returning();
    const telemetry: string[] = [], changes: string[] = [];
    const analytics: Analytics = { record: async (_id, event) => { telemetry.push(event); }, reserveAssistanceRequest: async () => null, ownsAssistanceRequest: async () => false };
    const transactions = transactionsFor(database), repository = new DrizzleFocusRepository(transactions);
    const seeds = createSeeds(database);
    const events = { changes: new Subject<string>(), presenceChanges: new Subject<PresenceChange>() };
    events.changes.subscribe(id => changes.push(id));
    const focus = new FocusService(repository, transactions, seeds, analytics, { now: () => new Date() }, events);

    const session = await focus.startSolo(owner.id, { intention: 'Deep focus step', durationMinutes: 25 }, 'solo-tx-1');
    assert.equal((await db.select().from(focusSessions)).length, 1);
    assert.equal((await db.select().from(sessionParticipants)).length, 1);

    await seeds.upsert(owner.id, { text: 'Old fictional draft' });
    const save = seeds.upsert.bind(seeds);
    seeds.upsert = async (...args) => { await save(...args); throw new Error('fixture failure after seed write'); };
    changes.length = 0;
    telemetry.length = 0;

    await assert.rejects(focus.checkout(session.id, owner.id, { outcome: 'progress', openSeed: 'New fictional draft' }), /fixture failure after seed write/);
    assert.equal((await seeds.get(owner.id))?.text, 'Old fictional draft');
    assert.equal((await repository.participant(session.id, owner.id))?.presence, 'active');
    assert.equal((await repository.participant(session.id, owner.id))?.activeSlotAccountId, owner.id);
    assert.deepEqual(changes, []);
    assert.deepEqual(telemetry, []);

    seeds.upsert = save;
    const observer = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1, options: `-c search_path=${schema}` });
    const origRecord = analytics.record;
    let observedCommit = false;
    analytics.record = async (...args) => {
      const rows = await observer.query('select status from focus_sessions where id = $1', [session.id]);
      observedCommit = rows.rows[0].status === 'completed';
      return origRecord(...args);
    };
    try {
      await focus.checkout(session.id, owner.id, { outcome: 'completed', openSeed: 'New fictional draft' });
    } finally {
      await observer.end();
    }
    assert.equal(observedCommit, true);
    assert.equal((await seeds.get(owner.id))?.text, 'New fictional draft');
    assert.deepEqual(telemetry, ['session_checked_out']);
    assert.deepEqual(changes, [session.id]);

    await focus.checkout(session.id, owner.id, { outcome: 'stopped', openSeed: null });
    assert.equal(telemetry.length, 1, 'repeated checkout emits no additional event');
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    client.release();
    await pool.end();
  }
});
