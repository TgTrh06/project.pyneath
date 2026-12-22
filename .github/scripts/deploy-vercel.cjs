const { spawnSync } = require('node:child_process');
const { validateDeploymentConfig } = require('./validate-deployment.cjs');

function vercelArgs(action, env) {
  const targets = { staging: 'preview', production: 'production' };
  if (!Object.hasOwn(targets, env.DEPLOY_ENVIRONMENT)) throw new Error('Unsupported Vercel deployment environment.');
  const target = targets[env.DEPLOY_ENVIRONMENT];
  if (action === 'pull') {
    return ['pull', '--yes', `--environment=${target}`, ...(target === 'preview' ? ['--git-branch=develop'] : [])];
  }
  if (action !== 'deploy') throw new Error('Unsupported Vercel action.');
  if (!/^[a-f0-9]{40}$/.test(env.DEPLOY_SHA || '')) throw new Error('A verified commit is required for Vercel deployment.');
  const args = ['deploy', '--yes', '--build-env', `VITE_API_URL=${env.API_URL}/api/v1`];
  if (target === 'production') return [...args, '--prod'];
  return [...args, '--environment=preview', '--meta', 'githubDeployment=1', '--meta', 'githubCommitRef=develop', '--meta', `githubCommitSha=${env.DEPLOY_SHA}`];
}
module.exports = { vercelArgs };
if (require.main === module) {
  try {
    validateDeploymentConfig(process.env);
    const result = spawnSync('vercel', vercelArgs(process.argv[2], process.env), { stdio: 'inherit', shell: false });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
