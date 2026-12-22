const fs = require('node:fs');
const scenarios = ['S1_CLEAN_MATCH','S2_PRICE_QTY_MISMATCH','S3_XML_PDF_TAMPER','S4_SCANNED_LOW_CONFIDENCE','S5_BEC_RISKY_MST','S6_SEMANTIC_BUNDLED_ZIP'];
async function waitForReadiness(apiUrl, { request = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 40 } = {}) {
  for (let i = 0; i < attempts; i++) {
    try {
      const response = await request(`${apiUrl}/health/ready`, { signal: AbortSignal.timeout(10000), redirect: 'error' });
      if (response.ok && (await response.json()).status === 'UP') return;
    } catch { /* Retry transient startup and connection failures. */ }
    if (i + 1 < attempts) await pause(3000);
  }
  throw new Error('API did not become ready within the deployment timeout.');
}
async function smoke({ WEB_URL, API_URL, DEPLOY_ENVIRONMENT, VERCEL_AUTOMATION_BYPASS_SECRET }, request = fetch) {
  const get = (url, options = {}) => request(url, { signal: AbortSignal.timeout(10000), redirect: 'error', ...options });
  // Send the optional Vercel credential only to the configured Preview Web origin.
  const headers = DEPLOY_ENVIRONMENT === 'staging' && VERCEL_AUTOMATION_BYPASS_SECRET
    ? { 'x-vercel-protection-bypass': VERCEL_AUTOMATION_BYPASS_SECRET } : {};
  const web = await get(WEB_URL, { headers });
  if (DEPLOY_ENVIRONMENT === 'staging' && [401, 403].includes(web.status)) throw new Error('Web is protected. Configure the optional staging automation bypass secret.');
  if (web.status !== 200 || !/Pyneath/i.test(await web.text())) throw new Error('Web smoke verification failed.');
  const response = await get(`${API_URL}/api/v1/showcase/scenarios`);
  if (!response.ok) throw new Error('Showcase request failed.');
  const data = await response.json(), items = Array.isArray(data) ? data : data.scenarios;
  const ids = new Set(items?.map(item => item.id));
  if (scenarios.some(id => !ids.has(id))) throw new Error('Showcase scenarios are incomplete.');
  for (const [path, method, allowed] of [
    ['/reconciliation/bundles','GET',[401]],
    ['/reconciliation/audit-events','GET',[401]],
    ['/reconciliation/audit-events/verify','POST',[401,403]],
  ]) {
    const result = await get(`${API_URL}/api/v1${path}`, { method });
    if (!allowed.includes(result.status)) throw new Error(`Unauthenticated access was not rejected for ${path}.`);
  }
}
module.exports = { waitForReadiness, smoke, scenarios };
if (require.main === module) {
  const operation = process.argv[2] === 'ready' ? waitForReadiness(process.env.API_URL) : smoke(process.env);
  operation.then(() => {
    if (process.argv[2] !== 'ready' && process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\n### Pyneath ${process.env.DEPLOY_ENVIRONMENT} smoke passed\n\n- Commit ${process.env.DEPLOY_SHA}\n- Web ${process.env.WEB_URL}\n- API ${process.env.API_URL}\n- Six showcase scenarios and unauthenticated guards verified.\n`);
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
