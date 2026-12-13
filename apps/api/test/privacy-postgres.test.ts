import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import type { DatabaseService } from '../src/platform/database/database.service';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import { hashPassword } from '../src/modules/identity/infrastructure/password';
import { readApiConfig } from '../src/platform/config/api-config';
import { focusSessions, sessionParticipants } from '../src/modules/focus/infrastructure/focus.schema';
import { DrizzleAccountRepository } from '../src/modules/identity/infrastructure/account.repository';
import { createIdentity, createIdentityStore, createPrivacy, createSeeds, transactionsFor } from './helpers/module-fixtures';

test('PostgreSQL export isolates accounts and deletion notifies only after commit', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async t => {
  const pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  const client = await pool.connect();
  const schema = `privacy_test_${randomBytes(8).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const folder = resolve(__dirname, '../../drizzle');
    for (const file of readdirSync(folder).filter(f => f.endsWith('.sql')).sort()) {
      await client.query(readFileSync(resolve(folder, file), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    const db = drizzle(client), database = { db } as unknown as DatabaseService;
    const store = createIdentityStore(database), identity = createIdentity(store, readApiConfig({}));
    const privacy = createPrivacy(database, identity.core);
    const [owner, outsider] = [randomUUID(), randomUUID()];
    const password = 'test-only-deletion-password';
    await db.insert(accounts).values(
      await Promise.all([owner, outsider].map(async (id, i) => ({ id, email: `privacy${i}@example.test`, passwordHash: await hashPassword(password) }))),
    );
    const [solo] = await db.insert(focusSessions).values({
      kind: 'solo',
      startedByAccountId: owner,
      durationMinutes: 5,
      startedAt: new Date(),
      endsAt: new Date(Date.now() + 300000),
      requestKey: randomUUID(),
    }).returning();
    await db.insert(sessionParticipants).values({ sessionId: solo.id, accountId: owner, intention: 'Private retained work' });

    const ownerExport = await privacy.export(owner);
    const outsiderExport = await privacy.export(outsider);
    assert.equal(ownerExport.sessions.length, 1);
    assert.equal(ownerExport.sessions[0].intention, 'Private retained work');
    assert.equal(outsiderExport.sessions.length, 0);

    const deleted: string[] = [];
    identity.core.deletedAccounts.subscribe(id => deleted.push(id));
    await assert.rejects(privacy.remove(owner, 'incorrect-password'));
    assert.deepEqual(deleted, []);

    const failingDatabase = { db: { select: db.select.bind(db), transaction: async () => { throw new Error('transaction failed'); } } } as unknown as DatabaseService;
    await assert.rejects(createPrivacy(failingDatabase, identity.core).remove(owner, password));
    assert.deepEqual(deleted, []);
    assert.equal((await db.select().from(accounts).where(eq(accounts.id, owner))).length, 1);

    await t.test('account deletion rolls back on failure and notifies after commit', async () => {
      const seeds = createSeeds(database);
      await seeds.upsert(owner, { text: 'Fictional private draft' });
      const accountStore = new DrizzleAccountRepository(transactionsFor(database));
      const failing = createPrivacy(database, identity.core, {
        email: accountStore.email.bind(accountStore),
        remove: async (id, context) => { await accountStore.remove(id, context); throw new Error('fixture failure after account deletion'); },
      });
      await assert.rejects(failing.remove(owner, password), /fixture failure after account deletion/);
      assert.deepEqual(deleted, []);
      assert.equal((await db.select().from(accounts).where(eq(accounts.id, owner))).length, 1);
      assert.equal((await seeds.get(owner))?.text, 'Fictional private draft');

      const observer = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1, options: `-c search_path=${schema}` });
      let committed: Promise<unknown> | undefined;
      const subscription = identity.core.deletedAccounts.subscribe(id => {
        if (id === owner) {
          committed = observer.query('select id from identity_accounts where id = $1', [owner])
            .then(result => assert.equal(result.rowCount, 0));
        }
      });
      try {
        await privacy.remove(owner, password);
        assert.ok(committed);
        await committed;
        assert.deepEqual(deleted, [owner]);
        assert.equal(await seeds.get(owner), null);
      } finally {
        subscription.unsubscribe();
        await observer.end();
      }
    });
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    client.release();
    await pool.end();
  }
});
