import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArgumentsHost } from '@nestjs/common';
import { BusinessError } from '../src/shared/kernel/business-error';
import type { TransactionContext, TransactionOptions } from '../src/shared/kernel/unit-of-work';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import type { DatabaseService } from '../src/platform/database/database.service';
import { PreferencesService } from '../src/modules/preferences/application/preferences.service';
import { ApiErrorFilter } from '../src/platform/http/api-error.filter';

test('unit of work scopes contexts to the owning transaction and invalidates them after success or failure', async () => {
  const connection = {};
  const database = { db: { transaction: async (work: (value: object) => Promise<unknown>) => work(connection) } } as unknown as DatabaseService;
  const transactions = new PostgresUnitOfWork(database);
  const other = new PostgresUnitOfWork(database);
  let saved: TransactionContext | undefined;
  await transactions.run(async context => {
    saved = context;
    assert.equal(transactions.reader(context), connection);
    assert.throws(() => other.reader(context));
  });
  assert.throws(() => transactions.reader(saved));
  await assert.rejects(transactions.run(async context => { saved = context; throw new Error('fixture rollback'); }));
  assert.throws(() => transactions.reader(saved));
  assert.equal(transactions.reader(), database.db);
});

test('preferences use case preserves defaults and persists OCR threshold & locale patches', async () => {
  const now = new Date('2026-12-19T00:00:00Z');
  const prefs = new PreferencesService(
    {
      get: async () => undefined,
      save: async (userId, patch, updatedAt) => ({
        userId,
        theme: patch.theme ?? 'system',
        palette: patch.palette ?? 'pine',
        ocrConfidenceThreshold: patch.ocrConfidenceThreshold ?? 85,
        locale: patch.locale ?? 'vi',
        updatedAt,
      }),
    },
    { now: () => now },
  );
  assert.deepEqual(await prefs.get('user-1'), {
    theme: 'system',
    palette: 'pine',
    ocrConfidenceThreshold: 85,
    locale: 'vi',
  });
  assert.deepEqual(await prefs.update('user-1', { ocrConfidenceThreshold: 90, locale: 'en' }), {
    theme: 'system',
    palette: 'pine',
    ocrConfidenceThreshold: 90,
    locale: 'en',
  });
});

test('unit of work preserves explicit isolation and leaves the default transaction configuration unchanged', async () => {
  const configurations: Array<TransactionOptions | undefined> = [];
  const database = {
    db: {
      transaction: async (work: (connection: object) => Promise<unknown>, options?: TransactionOptions) => {
        configurations.push(options);
        return work({});
      },
    },
  } as unknown as DatabaseService;
  const transactions = new PostgresUnitOfWork(database);
  await transactions.run(async () => undefined);
  await transactions.run(async () => undefined, { isolationLevel: 'repeatable read' });
  assert.deepEqual(configurations, [undefined, { isolationLevel: 'repeatable read' }]);
});

test('business errors retain the existing public HTTP error envelope', () => {
  let result: unknown;
  let status: number | undefined;
  const response = {
    getHeader: () => 'request-id',
    status: (value: number) => { status = value; return response; },
    json: (value: unknown) => { result = value; },
  };
  const host = { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost;
  new ApiErrorFilter().catch(new BusinessError('NOT_FOUND'), host);
  assert.equal(status, 404);
  assert.deepEqual(result, { code: 'NOT_FOUND', message: 'The route was not found.', requestId: 'request-id', details: [] });
});
