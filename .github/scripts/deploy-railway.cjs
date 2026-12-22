const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { validateDeploymentConfig } = require('./validate-deployment.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const serviceNames = { staging: { agent: 'agent-service-staging', api: 'api-staging' }, production: { agent: 'agent-service', api: 'api' } };
function railwayArgs(kind, env) {
  validateDeploymentConfig(env);
  if (!['agent', 'api'].includes(kind) || !/^[a-f0-9]{40}$/.test(env.DEPLOY_SHA || '')) throw new Error('Invalid Railway deployment target.');
  const target = ['--service', serviceNames[env.DEPLOY_ENVIRONMENT][kind], '--environment', env.RAILWAY_ENVIRONMENT, '--project', env.RAILWAY_PROJECT_ID];
  return {
    upload: ['up', ...(kind === 'agent' ? ['./services/agent-service', '--path-as-root'] : []), ...target,
      '--detach', '--json', '--message', `GitHub ${env.DEPLOY_SHA} run ${env.GITHUB_RUN_ID || 'manual'}/${env.GITHUB_RUN_ATTEMPT || '1'}`],
    list: ['deployment', 'list', ...target, '--json', '--limit', '20'],
  };
}
function runJson(args) {
  const result = spawnSync('railway', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Railway ${args[0]} failed. ${result.stderr || result.stdout}`);
  return JSON.parse(result.stdout);
}
async function deployRailway(kind, env, { run = runJson, wait = pause, attempts = 180, output = (key, value) => {
  if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);
}, log = console.log } = {}) {
  const args = railwayArgs(kind, env);
  const deployment = await run(args.upload);
  if (!/^[a-f0-9-]{36}$/.test(deployment.deploymentId || '')) throw new Error('Railway upload did not return a deployment ID.');
  output('deployment_id', deployment.deploymentId);
  log(`Waiting for ${kind} deployment ${deployment.deploymentId}. Build completion alone is not runtime readiness.`);
  let previous;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const deployments = await run(args.list);
    if (!Array.isArray(deployments)) throw new Error('Invalid Railway deployment status response.');
    const status = deployments.find(item => item.id === deployment.deploymentId)?.status || 'NOT_VISIBLE_YET';
    if (status !== previous) log(`${kind}: ${status}`);
    previous = status;
    if (status === 'SUCCESS') return deployment.deploymentId;
    if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED', 'CANCELED', 'CANCELLED', 'STOPPED'].includes(status)) throw new Error(`Railway ${kind} deployment ${deployment.deploymentId} ended as ${status}.`);
    if (attempt + 1 < attempts) await wait(5000);
  }
  throw new Error(`Railway ${kind} deployment ${deployment.deploymentId} did not become healthy before timeout.`);
}
module.exports = { railwayArgs, deployRailway };
if (require.main === module) deployRailway(process.argv[2], process.env).catch(error => { console.error(error.message); process.exitCode = 1; });
