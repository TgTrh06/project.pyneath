const { verifyStagingEvidence } = require('./verify-release.cjs');
const environments = { develop: 'staging', main: 'production' };
const services = {
  staging: { api: 'api-staging', agent: 'agent-service-staging' },
  production: { api: 'api', agent: 'agent-service' },
};

const validSha = value => /^[a-f0-9]{40}$/.test(value || '');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function isTrustedCi(run, context, branch, sha) {
  return run.path === '.github/workflows/ci.yml' && run.head_sha === sha && run.head_branch === branch &&
    run.head_repository?.full_name === `${context.repo.owner}/${context.repo.repo}` &&
    ['push', 'workflow_dispatch'].includes(run.event);
}
async function resolveDeployment({ github, context, core, pause = sleep, attempts = 24 }) {
  if (context.eventName !== 'workflow_dispatch') throw new Error('Unsupported deployment event.');
  const branch = context.ref.replace(/^refs\/heads\//, '');
  if (!Object.hasOwn(environments, branch)) throw new Error('Deployments are limited to develop and main.');
  const sha = context.payload.inputs?.expected_sha || context.sha;
  if (!validSha(sha)) throw new Error('Invalid deployment commit.');
  if (sha !== context.sha) {
    core.info('Deployment skipped: the dispatched branch moved beyond the CI commit.');
    return;
  }
  const { data: ref } = await github.rest.git.getRef({ ...context.repo, ref: `heads/${branch}` });
  if (ref.object.sha !== sha) {
    core.info('Deployment skipped: this commit is no longer the branch HEAD.');
    return;
  }
  const runId = context.payload.inputs?.ci_run_id;
  let proof;
  if (runId) {
    if (!/^[1-9]\d*$/.test(runId) || !Number.isSafeInteger(Number(runId))) throw new Error('Invalid CI run ID.');
    // CI's final job dispatches CD before CI's aggregate conclusion settles.
    for (let attempt = 0; attempt < attempts; attempt++) {
      const { data: run } = await github.rest.actions.getWorkflowRun({ ...context.repo, run_id: Number(runId) });
      if (!isTrustedCi(run, context, branch, sha)) throw new Error('CI proof must match this repository, workflow, branch and commit.');
      if (run.status === 'completed') {
        if (run.conclusion !== 'success') throw new Error('The selected CI run did not succeed.');
        proof = run;
        break;
      }
      if (attempt + 1 < attempts) await pause(5000);
    }
    if (!proof) throw new Error('CI did not finish successfully within the verification timeout.');
  } else {
    const runs = await github.paginate(github.rest.actions.listWorkflowRuns, {
      ...context.repo, workflow_id: 'ci.yml', branch, status: 'success', head_sha: sha, per_page: 100,
    });
    proof = runs.find(run => isTrustedCi(run, context, branch, sha) && run.status === 'completed' && run.conclusion === 'success');
    if (!proof) throw new Error('Run CI successfully for this exact branch commit before deploying.');
  }
  await ensureCurrentHead({ github, context, branch, sha });
  if (branch === 'main') {
    const evidence = await verifyStagingEvidence({ github, context, sha });
    core.setOutput('staging_sha', evidence.stagingSha);
  }
  const environment = environments[branch];
  core.setOutput('api_service', services[environment].api);
  core.setOutput('agent_service', services[environment].agent);
  core.setOutput('environment', environment);
  core.setOutput('branch', branch);
  core.setOutput('sha', sha);
  core.setOutput('ci_run_url', proof.html_url);
}
async function ensureCurrentHead({github, context, branch, sha}) {
  if (!Object.hasOwn(environments, branch) || !validSha(sha)) throw new Error('Invalid deployment target.');
  const {data} = await github.rest.git.getRef({...context.repo, ref: `heads/${branch}`});
  if (data.object.sha !== sha) throw new Error('Branch changed while deployment was queued. Deploy the latest successful CI commit.');
}
module.exports = resolveDeployment;
module.exports.ensureCurrentHead = ensureCurrentHead;
