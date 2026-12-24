const { spawnSync } = require('node:child_process');

function branchRuleset() {
  return {
    name: 'Verune main protection',
    target: 'branch',
    enforcement: 'active',
    bypass_actors: [],
    conditions: { ref_name: { include: ['refs/heads/main'], exclude: [] } },
    rules: [
      { type: 'deletion' },
      { type: 'non_fast_forward' },
    ],
  };
}

function ghApi(endpoint, method = 'GET', body) {
  const result = spawnSync('gh', ['api', endpoint, '--method', method, ...(body ? ['--input', '-'] : [])], {
    input: body ? JSON.stringify(body) : undefined,
    encoding: 'utf8',
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`GitHub ${method} ${endpoint}: ${result.stderr}`);
  return result.stdout.trim() ? JSON.parse(result.stdout) : undefined;
}

async function configureCicd({ repository, api = ghApi }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Invalid repository.');
  const base = `repos/${repository}`;
  const existing = await api(`${base}/rulesets`);
  const rule = branchRuleset();
  const found = existing.find(item => item.name === rule.name);
  const applied = await api(`${base}/rulesets${found ? '/' + found.id : ''}`, found ? 'PUT' : 'POST', rule);

  await api(`${base}/environments/production`, 'PUT', {
    wait_timer: 0,
    reviewers: [],
    prevent_self_review: false,
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
  });
  const policies = await api(`${base}/environments/production/deployment-branch-policies`);
  if (!policies.branch_policies.some(item => item.name === 'main' && item.type === 'branch')) {
    await api(`${base}/environments/production/deployment-branch-policies`, 'POST', { name: 'main', type: 'branch' });
  }
  for (const policy of policies.branch_policies) {
    if (policy.name !== 'main' || policy.type !== 'branch') {
      await api(`${base}/environments/production/deployment-branch-policies/${policy.id}`, 'DELETE');
    }
  }
  return { id: applied.id, name: applied.name, enforcement: applied.enforcement };
}

module.exports = { branchRuleset, configureCicd };
if (require.main === module) {
  if (process.argv[2] !== '--apply') console.log(JSON.stringify(branchRuleset(), null, 2));
  else configureCicd({ repository: process.env.GH_REPO || 'TgTrh06/project.verune' })
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
