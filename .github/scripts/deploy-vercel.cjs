const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { validateDeploymentConfig } = require('./validate-deployment.cjs');

function vercelArgs(action, env) {
  const targets = { staging: 'preview', production: 'production' };
  if (!Object.hasOwn(targets, env.DEPLOY_ENVIRONMENT)) throw new Error('Unsupported Vercel deployment environment.');
  const target = targets[env.DEPLOY_ENVIRONMENT];
  if (action === 'pull') {
    return ['pull', '--yes', `--environment=${target}`, ...(target === 'preview' ? ['--git-branch=develop'] : [])];
  }
  if (action === 'alias') {
    if (target !== 'preview') throw new Error('Explicit branch alias updates are limited to staging.');
    const alias = new URL(env.WEB_URL).hostname;
    const candidate = new URL(env.VERCEL_DEPLOYMENT_URL);
    if (!alias.includes('-git-develop-') || !alias.endsWith('.vercel.app') ||
      candidate.protocol !== 'https:' || !candidate.hostname.startsWith(alias.split('-git-develop-')[0] + '-') ||
      !candidate.hostname.endsWith('.vercel.app') || candidate.username || candidate.password ||
      candidate.pathname !== '/' || candidate.search || candidate.hash) throw new Error('Invalid staging alias or candidate deployment URL.');
    return ['alias', 'set', candidate.origin, alias, '--scope', env.VERCEL_ORG_ID];
  }
  if (action !== 'deploy') throw new Error('Unsupported Vercel action.');
  if (!/^[a-f0-9]{40}$/.test(env.DEPLOY_SHA || '')) throw new Error('A verified commit is required for Vercel deployment.');
  const args = ['deploy', '--yes', '--build-env', `VITE_API_URL=${env.API_URL}/api/v1`];
  if (target === 'production') return [...args, '--prod'];
  return [...args, '--environment=preview', '--meta', 'githubDeployment=1', '--meta', 'githubCommitRef=develop', '--meta', `githubCommitSha=${env.DEPLOY_SHA}`];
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
  console.log(`Vercel candidate: ${deploymentUrl}`);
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
