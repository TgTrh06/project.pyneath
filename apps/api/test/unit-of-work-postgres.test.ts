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
import { DrizzleReconciliationRepository } from '../src/modules/reconciliation/infrastructure/reconciliation.repository';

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
    const db = drizzle(pool);
    const orgId = randomUUID();
    const userId = randomUUID();
    const vendorId = randomUUID();

    await db.insert(organizations).values({ id: orgId, name: 'UOW Org', taxCode: '0100109106' });
    await db.insert(users).values({
      id: userId,
      organizationId: orgId,
      email: 'uow@example.test',
      fullName: 'UOW Admin',
      passwordHash: 'fixture',
      role: 'admin',
    });

    const transactions = new PostgresUnitOfWork({ db } as unknown as DatabaseService);
    const preferences = new DrizzlePreferencesRepository(transactions);
    const reconciliation = new DrizzleReconciliationRepository(transactions);

    const write = async (fail: boolean) =>
      transactions.run(async context => {
        await preferences.save(userId, { ocrConfidenceThreshold: 91, locale: 'en' }, new Date(), context);
        const vendor = await reconciliation.createVendor(
          {
            organizationId: orgId,
            code: 'V-UOW',
            name: 'Vendor UOW',
            taxCode: '0100109106',
            email: 'vendor-uow@example.test',
          },
          context,
        );
        assert.ok(vendor);
        assert.equal((await preferences.get(userId, context))?.ocrConfidenceThreshold, 91);
        if (fail) throw new Error('fixture failure after second owner write');
        return vendor.id;
      });

    await assert.rejects(write(true), /fixture failure/);
    assert.equal(await preferences.get(userId), undefined);
    assert.equal((await reconciliation.listVendors(orgId)).length, 0);

    const savedVendorId = await write(false);
    assert.equal((await preferences.get(userId))?.ocrConfidenceThreshold, 91);
    assert.equal((await reconciliation.listVendors(orgId))[0]?.id, savedVendorId);
    assert.notEqual(vendorId, savedVendorId);

    // Repeatable read snapshot isolation check
    await transactions.run(async context => {
      assert.equal((await preferences.get(userId, context))?.locale, 'en');
      await preferences.save(userId, { locale: 'vi' }, new Date());
      assert.equal((await preferences.get(userId, context))?.locale, 'en');
    }, { isolationLevel: 'repeatable read' });
    assert.equal((await preferences.get(userId))?.locale, 'vi');
  } finally {
    await pool?.end();
    await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await setup.end();
  }
});
