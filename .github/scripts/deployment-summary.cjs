const fs = require('node:fs');

function deploymentSummary(env) {
  const result = value => value || 'not started';
  return `\n## Deployment production\n\n- Commit: ${env.DEPLOY_SHA}\n- CI run: ${env.CI_RUN_URL}\n- Web: ${env.WEB_URL}\n- API: ${env.API_URL}\n- Vercel deployment: ${env.VERCEL_DEPLOYMENT_URL || 'not created'}\n\n| Component | Result | Deployment ID |\n|---|---|---|\n| Railway (Agent + API) | ${result(env.RAILWAY_OUTCOME)} | agent: ${env.AGENT_DEPLOYMENT_ID || '—'}, api: ${env.API_DEPLOYMENT_ID || '—'} |\n| API readiness | ${result(env.READY_OUTCOME)} | — |\n| Web | ${result(env.WEB_OUTCOME)} | — |\n| Final smoke | ${result(env.SMOKE_OUTCOME)} | — |\n\nA failed step stops subsequent deployment steps. No automatic database rollback. Retry only after reviewing component status and logs.\n`;
}

module.exports = { deploymentSummary };
if (require.main === module && process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, deploymentSummary(process.env));
}
