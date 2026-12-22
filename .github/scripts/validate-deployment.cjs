const required = ['RAILWAY_TOKEN', 'RAILWAY_PROJECT_ID', 'RAILWAY_ENVIRONMENT', 'VERCEL_TOKEN', 'VERCEL_ORG_ID', 'VERCEL_PROJECT_ID', 'WEB_URL', 'API_URL'];
function validateDeploymentConfig(env) {
  if (!['staging', 'production'].includes(env.DEPLOY_ENVIRONMENT)) throw new Error('Invalid deployment environment.');
  for (const name of required) if (!env[name]?.trim()) throw new Error(`Missing deployment setting ${name}.`);
  if (env.RAILWAY_ENVIRONMENT !== env.DEPLOY_ENVIRONMENT) throw new Error('Railway environment does not match the selected GitHub environment.');
  for (const name of ['WEB_URL', 'API_URL']) {
    const url = new URL(env[name]);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || env[name].endsWith('/')) {
      throw new Error(`${name} must be an HTTPS origin without a trailing slash, credentials or path.`);
    }
  }
}
module.exports = { validateDeploymentConfig };
if (require.main === module) validateDeploymentConfig(process.env);
