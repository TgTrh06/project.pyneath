const { readdirSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { Pool } = require('pg');
const { assertDisposableDatabaseUrl, assertLocalHttpUrl, verifyDatabaseIdentity } = require('./test-target.cjs');

async function main() {
  const apiUrl = process.env.PYNEATH_API_URL ?? process.env.PYNEATH_TEST_API_URL;
  const dbUrl = process.env.PYNEATH_TEST_DATABASE_URL ?? process.env.PYNEATH_DATABASE_URL;
  const webOrigin = process.env.PYNEATH_WEB_ORIGIN ?? 'http://127.0.0.1:5173';
  if (!apiUrl || !dbUrl) {
    throw new Error('Missing PYNEATH_API_URL and/or PYNEATH_TEST_DATABASE_URL; integration tests must not silently skip');
  }
  const base = assertLocalHttpUrl(apiUrl, 'PYNEATH_API_URL', '/api/v1');
  assertLocalHttpUrl(webOrigin, 'PYNEATH_WEB_ORIGIN');
  const target = assertDisposableDatabaseUrl(dbUrl, 'PYNEATH_TEST_DATABASE_URL');
  const database = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 3000 });
  try {
    await verifyDatabaseIdentity(database, target.database);
    await database.query('select 1 from identity_accounts limit 1');
  } finally {
    await database.end();
  }

  const ready = await fetch(new URL('/health/ready', base), { signal: AbortSignal.timeout(5000) });
  if (!ready.ok) throw new Error('Test API is not ready');

  const testDir = resolve(__dirname, '../dist-test/test');
  const files = readdirSync(testDir)
    .filter(name => name.endsWith('.test.js') && (name.startsWith('socratic') || name.endsWith('postgres.test.js')))
    .map(name => resolve(testDir, name));

  if (files.length === 0) {
    throw new Error('No compiled VIN-02 HTTP/Postgres test suites found in dist-test/test');
  }

  const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], {
    stdio: 'inherit',
    env: process.env,
  });
  if (result.error || result.status !== 0) throw new Error('VIN-02 HTTP integration tests failed');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
