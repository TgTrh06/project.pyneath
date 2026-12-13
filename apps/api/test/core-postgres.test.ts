import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { DatabaseService } from '../src/platform/database/database.service';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import { profiles } from '../src/modules/profile/infrastructure/profile.schema';
import { createAnalytics, createFocus, createPreferences, createSeeds } from './helpers/module-fixtures';

test('core PostgreSQL flow preserves ownership, solo focus lifecycle, preferences and seed uniqueness', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 2 });
  const client = await pool.connect();
  const schema = `core_test_${randomBytes(8).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const folder = resolve(__dirname, '../../drizzle');
    for (const file of readdirSync(folder).filter(f => f.endsWith('.sql')).sort()) {
      await client.query(readFileSync(resolve(folder, file), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    const db = drizzle(client), database = { db } as unknown as DatabaseService;
    const analytics = createAnalytics(database);
    const focus = createFocus(database, analytics);
    const seeds = createSeeds(database);
    const preferences = createPreferences(database);

    const ids = [randomUUID(), randomUUID()];
    await db.insert(accounts).values(ids.map((id, i) => ({ id, email: `member${i}@example.test`, passwordHash: 'fixture' })));
    await db.insert(profiles).values(ids.map((accountId, i) => ({ accountId, displayName: `Member ${i}`, timezone: 'Asia/Ho_Chi_Minh' })));

    await preferences.update(ids[0], { focusPreset: { durationMinutes: 25, soundscapeId: 'rain' } });
    assert.equal((await preferences.get(ids[0])).focusPreset?.soundscapeId, 'rain');

    const solo = await focus.startSolo(ids[0], { intention: 'Mở lại chương đang dở', durationMinutes: 5 }, randomUUID());
    assert.equal((await focus.snapshot(solo.id, ids[0])).intention, 'Mở lại chương đang dở');
    await assert.rejects(focus.snapshot(solo.id, ids[1]));

    await focus.checkout(solo.id, ids[0], { outcome: 'stopped', openSeed: 'Đọc từ mục tiếp theo' });
    assert.equal((await seeds.get(ids[0]))?.text, 'Đọc từ mục tiếp theo');
    await seeds.upsert(ids[0], { text: 'Viết một đoạn mở đầu' });
    assert.equal((await seeds.get(ids[0]))?.text, 'Viết một đoạn mở đầu');
    assert.equal((await focus.active(ids[0])), null);
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    client.release();
    await pool.end();
  }
});
