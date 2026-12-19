import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { readApiConfig, ConfigError } from '../src/platform/config/api-config';

const { boundaryError, publicExportError, checkBoundaries, crossOwnerWriteErrors } = require('../../scripts/check-boundaries.cjs') as {
  boundaryError(source: string, target: string): string | undefined;
  publicExportError(source: string, target: string, names: string[]): string | undefined;
  checkBoundaries(root: string): { files: number; errors: string[] };
  crossOwnerWriteErrors(source: string, importedNames: string[]): string[];
};

test('API config is isolated from legacy environment, parses S3/storage fields and redacts errors', () => {
  const config = readApiConfig({ SERVER_PORT: '8080', DATABASE_URL: 'legacy-secret' });
  assert.equal(config.API_PORT, 8081);
  assert.equal(config.API_HOST, '127.0.0.1');
  assert.equal(config.API_DATABASE_URL, undefined);
  assert.equal(config.S3_REGION, 'auto');
  assert.equal(config.S3_FORCE_PATH_STYLE, 'true');
  assert.equal(config.LOCAL_STORAGE_DIR, '/tmp/pyneath-storage');
  for (const invalid of [
    { API_PORT: '0' }, { API_PORT: '65536' }, { API_HOST: 'arbitrary-host' },
    { API_DB_POOL_MAX: '5000' }, { API_DB_TIMEOUT_MS: '0' },
    { API_WEB_ORIGIN: 'not-a-url' }, { API_WEB_ORIGIN: 'https://example.test/path' },
    { API_DATABASE_URL: 'not-a-url-private-secret' }, { API_DATABASE_URL: 'https://private-secret@example.test' },
    { S3_ENDPOINT: 'not-a-s3-url-secret' },
    { API_LOG_LEVEL: 'trace' },
  ]) {
    assert.throws(() => readApiConfig(invalid), error => {
      assert.ok(error instanceof ConfigError);
      assert.ok(!error.message.includes('private-secret'));
      assert.ok(!error.message.includes('example.test'));
      return true;
    });
  }
});

test('module checks reject cross-owner persistence, infrastructure in domain and inward platform imports', () => {
  assert.ok(boundaryError('modules/reconciliation/application/reconciliation.service.ts', 'modules/identity/infrastructure/identity.schema.ts'));
  assert.ok(boundaryError('modules/reconciliation/domain/reconciliation.ts', 'drizzle-orm/pg-core'));
  assert.ok(boundaryError('modules/reconciliation/application/reconciliation.service.ts', '@nestjs/common'));
  assert.ok(boundaryError('modules/reconciliation/domain/reconciliation.ts', 'modules/reconciliation/application/reconciliation.service.ts'));
  assert.ok(boundaryError('shared/kernel/transaction.ts', 'drizzle-orm'));
  assert.ok(boundaryError('shared/kernel/transaction.ts', 'platform/database/database.service.ts'));
  assert.ok(boundaryError('platform/http/controller.ts', 'modules/identity/public-api.ts'));
  assert.equal(boundaryError('modules/reconciliation/application/reconciliation.service.ts', 'modules/identity/public-api.ts'), undefined);
  assert.equal(boundaryError('modules/reconciliation/reconciliation.module.ts', 'modules/identity/identity.module.ts'), undefined);
  assert.equal(boundaryError('modules/reconciliation/infrastructure/reconciliation.repository.ts', 'drizzle-orm'), undefined);
  assert.deepEqual(checkBoundaries(resolve(__dirname, '../../src')).errors, []);
});

test('public module interfaces reject concrete exports even under a renamed implementation file', () => {
  assert.ok(publicExportError('modules/reconciliation/public-api.ts', './infrastructure/reconciliation.repository', ['DrizzleReconciliationRepository']));
  assert.ok(publicExportError('modules/reconciliation/public-api.ts', './application/reconciliation.service', ['ReconciliationService']));
  assert.ok(publicExportError('modules/reconciliation/public-api.ts', './implementation', ['ConcreteAdapter']));
  assert.ok(publicExportError('modules/reconciliation/public-api.ts', './infrastructure/reconciliation.schema', ['vendors']));
  assert.equal(publicExportError('modules/reconciliation/public-api.ts', './application/reconciliation.ports', ['RECONCILIATION_REPOSITORY', 'ReconciliationRepository']), undefined);
});

test('schema inventory permits existing infrastructure reads without permitting foreign writes', () => {
  assert.equal(boundaryError('modules/reconciliation/infrastructure/reconciliation.schema.ts', 'modules/identity/infrastructure/identity.schema.ts'), undefined);
  assert.ok(boundaryError('modules/reconciliation/application/reconciliation.service.ts', 'modules/identity/infrastructure/identity.schema.ts'));
  assert.ok(boundaryError('modules/reconciliation/infrastructure/other.repository.ts', 'modules/identity/infrastructure/identity.schema.ts'));
  assert.ok(boundaryError('modules/reconciliation/infrastructure/reconciliation.repository.ts', 'modules/identity/infrastructure/identity.repository.ts'));
  assert.deepEqual(crossOwnerWriteErrors('db.select().from(users); db.update(vendors).set({});', ['users']), []);
  for (const operation of ['insert', 'update', 'delete']) {
    assert.equal(crossOwnerWriteErrors(`db.${operation}(users)`, ['users']).length, 1);
  }
  assert.equal(crossOwnerWriteErrors('db.execute(sql`UPDATE ${users} SET status = 1`)', ['users']).length, 1);
});
