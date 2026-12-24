const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { validateDeploymentConfig } = require('./validate-deployment.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const serviceNames = { agent: 'agent-service', api: 'api' };

function railwayArgs(kind, env) {
  validateDeploymentConfig(env);
  if (!Object.hasOwn(serviceNames, kind) || !/^[a-f0-9]{40}$/.test(env.DEPLOY_SHA || '')) {
    throw new Error('Invalid Railway deployment target.');
  }
  const target = [
    '--service', serviceNames[kind],
    '--environment', env.RAILWAY_ENVIRONMENT,
    '--project', env.RAILWAY_PROJECT_ID,
  ];
  return {
    upload: [
      'up',
      ...(kind === 'agent' ? ['./services/agent', '--path-as-root'] : []),
      ...target,
      '--detach',
      '--json',
      '--message',
      `GitHub ${env.DEPLOY_SHA} run ${env.GITHUB_RUN_ID || 'manual'}/${env.GITHUB_RUN_ATTEMPT || '1'}`,
    ],
    list: ['deployment', 'list', ...target, '--json', '--limit', '20'],
  };
}

function runJson(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('railway', args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = [];
    const stderr = [];
    child.stdout.on('data', chunk => stdout.push(chunk));
    child.stderr.on('data', chunk => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', status => {
      const out = Buffer.concat(stdout).toString('utf8');
      const err = Buffer.concat(stderr).toString('utf8');
      if (status !== 0) {
        reject(new Error(`Railway ${args[0]} failed. ${err || out}`));
        return;
      }
      try {
        resolve(JSON.parse(out));
      } catch (parseErr) {
        reject(new Error(`Railway ${args[0]} returned invalid JSON: ${parseErr.message}`));
      }
    });
  });
}

function appendOutput(env, key, value) {
  if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);
}

async function deployRailway(kind, env, {
  run = runJson,
  wait = pause,
  attempts = 180,
  output = (key, value) => appendOutput(env, key, value),
  log = console.log,
} = {}) {
  const args = railwayArgs(kind, env);
  const deployment = await run(args.upload);
  if (!/^[a-f0-9-]{36}$/.test(deployment.deploymentId || '')) {
    throw new Error(`Railway ${kind} upload did not return a deployment ID.`);
  }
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
    if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED', 'CANCELED', 'CANCELLED', 'STOPPED'].includes(status)) {
      throw new Error(`Railway ${kind} deployment ${deployment.deploymentId} ended as ${status}.`);
    }
    if (attempt + 1 < attempts) await wait(5000);
  }
  throw new Error(`Railway ${kind} deployment ${deployment.deploymentId} did not become healthy before timeout.`);
}

async function deployRailwayAll(env, opts = {}) {
  validateDeploymentConfig(env);
  const output = opts.output || ((key, value) => appendOutput(env, key, value));
  const results = await Promise.allSettled([
    deployRailway('agent', env, { ...opts, output: (k, v) => output(`agent_${k}`, v) }),
    deployRailway('api', env, { ...opts, output: (k, v) => output(`api_${k}`, v) }),
  ]);
  const failures = results.filter(r => r.status === 'rejected').map(r => r.reason?.message || String(r.reason));
  if (failures.length) throw new Error(failures.join(' | '));
  return { agent: results[0].value, api: results[1].value };
}

module.exports = { railwayArgs, deployRailway, deployRailwayAll };
if (require.main === module) {
  const mode = process.argv[2];
  const task = mode === 'parallel' ? deployRailwayAll(process.env) : deployRailway(mode, process.env);
  task.catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
