const environments = { develop: 'staging', main: 'production' };
const services = {
  staging: { api: 'api-staging', agent: 'agent-service-staging' },
  production: { api: 'api', agent: 'agent-service' },
};

async function resolveDeployment({ github, context, core }) {
  const run = context.payload.workflow_run;
  const automatic = context.eventName === 'workflow_run';
  if (!automatic && context.eventName !== 'workflow_dispatch') throw new Error('Unsupported deployment event.');
  if (automatic && (run.conclusion !== 'success' || !['push', 'workflow_dispatch'].includes(run.event))) {
    core.info('Deployment skipped because CI did not succeed for a branch commit.');
    return;
  }
  const branch = automatic ? run.head_branch : context.ref.replace(/^refs\/heads\//, '');
  const environment = Object.hasOwn(environments, branch) ? environments[branch] : undefined;
  if (!environment) throw new Error('Deployments are limited to develop and main.');
  const sha = automatic ? run.head_sha : context.sha;
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid deployment commit.');
  const repository = `${context.repo.owner}/${context.repo.repo}`;
  if (automatic && run.head_repository?.full_name !== repository) throw new Error('CI must originate in this repository.');
  if (!automatic) {
    const runs = await github.paginate(github.rest.actions.listWorkflowRuns, {
      ...context.repo, workflow_id: 'ci.yml', branch, status: 'success', head_sha: sha, per_page: 100,
    });
    if (!runs.some(candidate => candidate.head_sha === sha && candidate.head_branch === branch &&
      candidate.head_repository?.full_name === repository && ['push', 'workflow_dispatch'].includes(candidate.event))) {
      throw new Error('Run CI successfully for this exact branch commit before deploying.');
    }
  }
  const { data: ref } = await github.rest.git.getRef({ ...context.repo, ref: `heads/${branch}` });
  if (ref.object.sha !== sha) {
    core.info('Deployment skipped because the branch has advanced beyond this CI commit.');
    return;
  }
  core.setOutput('api_service', services[environment].api);
  core.setOutput('agent_service', services[environment].agent);
  core.setOutput('environment', environment);
  core.setOutput('branch', branch);
  core.setOutput('sha', sha);
}
async function ensureCurrentHead({github, context, branch, sha}) {
  if (!Object.hasOwn(environments, branch) || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid deployment target.');
  const {data} = await github.rest.git.getRef({...context.repo, ref: `heads/${branch}`});
  if (data.object.sha !== sha) throw new Error('Branch changed while deployment was queued. Deploy the latest successful CI commit.');
}
module.exports = resolveDeployment;
module.exports.ensureCurrentHead = ensureCurrentHead;
