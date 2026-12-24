const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { validateDeploymentConfig } = require('./validate-deployment.cjs');

function vercelArgs(action, env) {
  validateDeploymentConfig(env);
  if (action === 'pull') {
    return ['pull', '--yes', '--environment=production'];
  }
  if (action !== 'deploy') throw new Error('Unsupported Vercel action.');
  if (!/^[a-f0-9]{40}$/.test(env.DEPLOY_SHA || '')) {
    throw new Error('A verified commit is required for Vercel deployment.');
  }
  return ['deploy', '--yes', '--build-env', `VITE_API_URL=${env.API_URL}/api/v1`, '--prod'];
}

function runVercel(action, env, run = spawnSync) {
  validateDeploymentConfig(env);
  const result = run('vercel', vercelArgs(action, env), { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, shell: false });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Vercel ${action} failed with exit ${result.status}.`);
  if (action !== 'deploy') return;
  const lines = result.stdout.trim().split(/\s+/);
  const deploymentUrl = lines.findLast(line => /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(line));
  if (!deploymentUrl) throw new Error('Vercel did not return a deployment URL.');
  console.log(`Vercel production deployment: ${deploymentUrl}`);
  if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `deployment_url=${deploymentUrl}\n`);
  return deploymentUrl;
}

module.exports = { vercelArgs, runVercel };
if (require.main === module) {
  try {
    runVercel(process.argv[2], process.env);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
