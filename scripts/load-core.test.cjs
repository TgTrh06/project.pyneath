const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { percentile, workloadSlot, summarize } = require('./load-core.cjs');

test('load metrics use nearest-rank percentiles and preserve the 60/20/15/5 reconciliation workload', () => {
  assert.equal(percentile([1, 2, 3, 4, 100], 0.95), 100);
  const counts = { read: 0, workspace: 0, mutation: 0, profile: 0 };
  for (let index = 0; index < 20; index++) counts[workloadSlot(index)]++;
  assert.deepEqual(counts, { read: 12, workspace: 4, mutation: 3, profile: 1 });
  assert.deepEqual(summarize([{ label: 'read', duration: 10, ok: true }, { label: 'read', duration: 20, ok: false }]).read, {
    requests: 2,
    errors: 1,
    errorRate: 0.5,
    p50Ms: 10,
    p95Ms: 20,
    p99Ms: 20,
  });

  const source = readFileSync(resolve(__dirname, './load-core.cjs'), 'utf8');
  assert.ok(source.includes('/reconciliation/bundles'));
  assert.ok(source.includes('/me/preferences'));
  assert.ok(source.includes('insert into users'));
  assert.ok(!source.includes('identity_accounts'));
});
