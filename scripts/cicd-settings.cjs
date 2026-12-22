const { spawnSync } = require('node:child_process');
const requiredChecks = [
  'Release policy',
  'Gate 1 — Lint, Build & Security Audit',
  'Gate 2 — Python Agent, OCR & LangGraph Tests',
  'Gate 3 — Web Unit & Boundary Tests',
  'Gate 4 — API & PostgreSQL 17 Integration Tests',
  'Gate 5 — Live Stack E2E (Playwright Chromium + Axe WCAG AA)',
];
function branchRuleset(branch, integrationId) {
  if (!['develop', 'main'].includes(branch) || !Number.isSafeInteger(integrationId)) throw new Error('Invalid branch policy target.');
  return {
    name: `Pyneath ${branch} delivery`, target: 'branch', enforcement: 'active', bypass_actors: [],
    conditions: { ref_name: { include: [`refs/heads/${branch}`], exclude: [] } },
    rules: [
      { type: 'deletion' }, { type: 'non_fast_forward' },
      { type: 'pull_request', parameters: {
        required_approving_review_count: 0, dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false, require_last_push_approval: false,
        required_review_thread_resolution: true,
        // History synchronization PRs need merge ancestry; feature PRs use squash.
        allowed_merge_methods: branch === 'main' ? ['merge'] : ['merge', 'squash'],
      } },
      { type: 'required_status_checks', parameters: {
        strict_required_status_checks_policy: true, do_not_enforce_on_create: false,
        required_status_checks: requiredChecks.map(context => ({ context, integration_id: integrationId })),
      } },
    ],
  };
}
function ghApi(endpoint, method = 'GET', body) {
  const result = spawnSync('gh', ['api', endpoint, '--method', method, ...(body ? ['--input', '-'] : [])], {
    input: body ? JSON.stringify(body) : undefined, encoding: 'utf8', shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`GitHub ${method} ${endpoint}: ${result.stderr}`);
  return result.stdout.trim() ? JSON.parse(result.stdout) : undefined;
}
async function configureCicd({ repository, integrationId, api = ghApi }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Invalid repository.');
  const base = `repos/${repository}`;
  const existing = await api(`${base}/rulesets`);
  const applied = [];
  for (const branch of ['develop', 'main']) {
    const rule = branchRuleset(branch, integrationId);
    const found = existing.find(item => item.name === rule.name);
    applied.push(await api(`${base}/rulesets${found ? '/' + found.id : ''}`, found ? 'PUT' : 'POST', rule));
  }
  for (const [environment, branch] of [['staging', 'develop'], ['production', 'main']]) {
    await api(`${base}/environments/${environment}`, 'PUT', {
      wait_timer: 0, reviewers: [], prevent_self_review: false,
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
    });
    const policies = await api(`${base}/environments/${environment}/deployment-branch-policies`);
    if (!policies.branch_policies.some(item => item.name === branch && item.type === 'branch')) {
      await api(`${base}/environments/${environment}/deployment-branch-policies`, 'POST', { name: branch, type: 'branch' });
    }
    for (const policy of policies.branch_policies) {
      if (policy.name !== branch || policy.type !== 'branch') await api(`${base}/environments/${environment}/deployment-branch-policies/${policy.id}`, 'DELETE');
    }
  }
  await api(base, 'PATCH', { allow_merge_commit: true, allow_squash_merge: true, allow_rebase_merge: false });
  return applied.map(item => ({ id: item.id, name: item.name, enforcement: item.enforcement }));
}
module.exports = { branchRuleset, configureCicd, requiredChecks };
if (require.main === module) {
  if (process.argv[2] !== '--apply') console.log(JSON.stringify(['develop', 'main'].map(branch => branchRuleset(branch, 15368)), null, 2));
  else configureCicd({ repository: process.env.GH_REPO || 'TgTrh06/project.pyneath', integrationId: 15368 })
    .then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
