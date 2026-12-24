import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { organizations, users } from '../src/modules/identity/infrastructure/identity.schema';
import type { DatabaseService } from '../src/platform/database/database.service';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { DrizzlePreferencesRepository } from '../src/modules/preferences/infrastructure/preferences.repository';
import { DrizzleExpensesRepository } from '../src/modules/expenses/infrastructure/expenses.repository';
import { EnterpriseBootstrapService } from '../src/modules/expenses/infrastructure/enterprise-bootstrap.service';
import { DrizzleAccountRepository } from '../src/modules/identity/infrastructure/account.repository';
import { readApiConfig } from '../src/platform/config/api-config';

test('owner repositories roll back together and EnterpriseBootstrapService is idempotent on PostgreSQL', { skip: !process.env.VERUNE_TEST_DATABASE_URL }, async () => {
  const schema = `uow_test_${randomBytes(8).toString('hex')}`;
  const setup = new Pool({ connectionString: process.env.VERUNE_TEST_DATABASE_URL, max: 1 });
  let pool: Pool | undefined;
  try {
    await setup.query(`CREATE SCHEMA "${schema}"`);
    await setup.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    for (const name of readdirSync(migrations).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
      await setup.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    pool = new Pool({ connectionString: process.env.VERUNE_TEST_DATABASE_URL, max: 2, options: `-c search_path=${schema}` });
    const db = drizzle(pool);

    const transactions = new PostgresUnitOfWork({ db } as unknown as DatabaseService);
    const preferences = new DrizzlePreferencesRepository(transactions);
    const expenses = new DrizzleExpensesRepository(transactions);
    const accounts = new DrizzleAccountRepository(transactions);

    // 1. Verify EnterpriseBootstrapService idempotency with DEMO_MODE=true
    const bootstrap = new EnterpriseBootstrapService(
      readApiConfig({ DEMO_MODE: 'true' }),
      accounts,
      expenses,
      transactions,
    );
    const first = await bootstrap.bootstrapEnterprise();
    assert.equal(first.createdOrg, true);
    assert.equal(first.createdAdmin, true);
    const second = await bootstrap.bootstrapEnterprise();
    assert.equal(second.createdOrg, false);
    assert.equal(second.createdAdmin, false);
    assert.equal(second.organizationId, first.organizationId);
    assert.equal((await expenses.listVendors(first.organizationId)).length, 2);
    assert.equal((await expenses.listExpenses(first.organizationId)).length, 3);

    // 2. Verify cross-owner transaction rollback & commit + repeatable read isolation
    const orgId = first.organizationId;
    const userId = randomUUID();
    await db.insert(users).values({
      id: userId,
      organizationId: orgId,
      email: 'uow@example.test',
      fullName: 'UOW Admin',
      passwordHash: 'fixture',
      role: 'admin',
    });

    const write = async (fail: boolean) =>
      transactions.run(async context => {
        await preferences.save(userId, { ocrConfidenceThreshold: 91, locale: 'en' }, new Date(), context);
        assert.equal((await preferences.get(userId, context))?.ocrConfidenceThreshold, 91);
        if (fail) throw new Error('fixture failure after write');
      });

    await assert.rejects(write(true), /fixture failure/);
    assert.equal(await preferences.get(userId), undefined);

    await write(false);
    assert.equal((await preferences.get(userId))?.ocrConfidenceThreshold, 91);

    await transactions.run(async context => {
      assert.equal((await preferences.get(userId, context))?.locale, 'en');
      await preferences.save(userId, { locale: 'vi' }, new Date());
      assert.equal((await preferences.get(userId, context))?.locale, 'en');
    }, { isolationLevel: 'repeatable read' });
    assert.equal((await preferences.get(userId))?.locale, 'vi');

    assert.equal((await db.select().from(organizations)).length, 1);
  } finally {
    await pool?.end();
    await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await setup.end();
  }
});
