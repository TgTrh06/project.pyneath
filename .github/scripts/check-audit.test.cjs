const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkAudit } = require('./check-audit.cjs');

const fixtureException = {
  id: 'GHSA-67mh-4wv8-2f99',
  package: 'esbuild',
  version: '0.18.20',
  severity: 'moderate',
  path: 'apps__api>drizzle-kit>@esbuild-kit/esm-loader>@esbuild-kit/core-utils>esbuild',
  scope: 'development',
  expires: '2027-06-30',
  owner: 'project maintainers',
  reason: 'Build tooling only; serve mode is unused.',
  mitigation: 'Run schema tooling only on trusted local/CI databases.',
  removeWhen: 'Drizzle Kit removes the legacy esbuild loader.',
  exploitConditions: 'Requires starting esbuild dev server and visiting an untrusted page.',
};

const report = () => ({
  metadata: { vulnerabilities: { moderate: 1 } },
  advisories: {
    one: {
      github_advisory_id: fixtureException.id,
      module_name: fixtureException.package,
      severity: fixtureException.severity,
      findings: [{ version: fixtureException.version, paths: [fixtureException.path] }],
    },
  },
});

test('audit exceptions match exact advisory, version, path, severity and expiry', () => {
  const validDate = new Date('2027-01-15T00:00:00Z');
  assert.equal(checkAudit(report(), [fixtureException], validDate).accepted.length, 1);
  for (const changed of [
    { path: 'different>dependency' },
    { version: '0.18.19' },
    { severity: 'high' },
    { id: 'other-advisory' },
  ]) {
    assert.equal(checkAudit(report(), [{ ...fixtureException, ...changed }], validDate).unknown.length, 1);
  }
  assert.equal(checkAudit(report(), [fixtureException], new Date('2027-07-01T00:00:00Z')).unknown.length, 1);
  const extra = report();
  extra.advisories.one.findings[0].paths.push('new>exposure');
  assert.equal(checkAudit(extra, [fixtureException], validDate).unknown.length, 1);
});

test('audit fails closed on registry errors and malformed or missing findings', () => {
  for (const value of [null, {}, { error: 'registry down' }, { metadata: { vulnerabilities: { high: 1 } }, advisories: {} }]) {
    assert.throws(() => checkAudit(value));
  }
});
