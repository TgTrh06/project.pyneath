import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { organizations, passwordResetCodes, sessions, users } from '../src/modules/identity/infrastructure/identity.schema';
import { createAccountProvisioning, createIdentityStore, transactionsFor } from './helpers/module-fixtures';
import type { DatabaseService } from '../src/platform/database/database.service';

// Opt-in only: never uses API_DATABASE_URL or the user's normal schema.
test('PostgreSQL migrations 0001..0004 enforce unique users, org cascade, session cascade, and password_reset_codes lifecycle', { skip: !process.env.VERUNE_TEST_DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.VERUNE_TEST_DATABASE_URL, max: 1, connectionTimeoutMillis: 3000 });
  const client = await pool.connect();
  const schema = `identity_test_${randomBytes(8).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const folder = resolve(__dirname, '../../drizzle');
    for (const file of readdirSync(folder).filter(f => f.endsWith('.sql')).sort()) {
      const migration = readFileSync(resolve(folder, file), 'utf8').replaceAll('"public"', `"${schema}"`);
      await client.query(migration);
    }
    const db = drizzle(client);
    const fakeDb = { db } as unknown as DatabaseService;
    const repository = createIdentityStore(fakeDb);
    const accounts = createAccountProvisioning(fakeDb);
    const uow = transactionsFor(fakeDb);

    const { org, admin } = await uow.run(async ctx => {
      const createdOrg = await accounts.createOrganization(
        { organizationName: 'Org One', taxCode: '0100109106' },
        ctx,
      );
      const createdAdmin = await accounts.createUserInTransaction(
        {
          organizationId: createdOrg.organizationId,
          fullName: 'Admin One',
          email: 'owner@example.test',
          password: 'StrongPassword123!',
          role: 'admin',
          vendorId: null,
        },
        ctx,
      );
      return { org: createdOrg, admin: createdAdmin };
    });
    assert.ok(org.organizationId);
    assert.ok(admin);
    assert.equal(admin.role, 'admin');

    // Duplicate email rejected cleanly
    const dup = await repository.createOrgUser({
      organizationId: org.organizationId,
      fullName: 'Dup Admin',
      email: 'owner@example.test',
      passwordHash: 'test-fixture-only',
      role: 'accountant',
      vendorId: null,
    });
    assert.equal(dup, undefined);
    assert.equal((await db.select().from(organizations)).length, 1);

    await db.insert(sessions).values({
      tokenHash: 'fixture-token',
      userId: admin.id,
      csrfToken: 'fixture-csrf',
      expiresAt: new Date(Date.now() + 1000),
    });

    const resetRow = await repository.createPasswordResetCode({
      organizationId: org.organizationId,
      userId: admin.id,
      codeHash: 'otp-hash-1',
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      now: new Date(),
    });
    assert.equal(resetRow.attempts, 0);
    const bumped = await repository.incrementPasswordResetAttempts(resetRow.id);
    assert.equal(bumped?.attempts, 1);
    const marked = await repository.markPasswordResetCodeVerified(
      resetRow.id,
      'reset-token-hash-1',
      new Date(),
      new Date(Date.now() + 10 * 60 * 1000),
    );
    assert.equal(marked, true);

    await db.delete(users).where(eq(users.id, admin.id));
    assert.equal((await db.select().from(sessions)).length, 0);
    assert.equal((await db.select().from(passwordResetCodes)).length, 0);

    const future = new Date(Date.now() + 60000);
    const past = new Date(0);
    await db.insert(sessions).values([
      { tokenHash: 'old-token', userId: null, csrfToken: 'old-csrf', expiresAt: future },
      { tokenHash: 'collision', userId: null, csrfToken: 'other-csrf', expiresAt: future },
      { tokenHash: 'expired-token', userId: null, csrfToken: 'expired-csrf', expiresAt: past },
    ]);
    await assert.rejects(
      repository.rotateSession('old-token', { tokenHash: 'collision', userId: null, csrfToken: 'new-csrf', expiresAt: future }),
    );
    assert.deepEqual((await db.select().from(sessions)).map(row => row.tokenHash).sort(), ['collision', 'expired-token', 'old-token']);
    await repository.rotateSession('old-token', { tokenHash: 'new-token', userId: null, csrfToken: 'new-csrf', expiresAt: future });
    assert.deepEqual((await db.select().from(sessions)).map(row => row.tokenHash).sort(), ['collision', 'new-token']);
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    client.release();
    await pool.end();
  }
});
