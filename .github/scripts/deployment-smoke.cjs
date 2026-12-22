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
async function smoke({ WEB_URL, API_URL, DEPLOY_ENVIRONMENT, VERCEL_AUTOMATION_BYPASS_SECRET }, request = fetch, { checkCors = true } = {}) {
  const get = (url, options = {}) => request(url, { signal: AbortSignal.timeout(10000), redirect: 'error', ...options });
  // Send the optional Vercel credential only to the configured Preview Web origin.
  const headers = DEPLOY_ENVIRONMENT === 'staging' && VERCEL_AUTOMATION_BYPASS_SECRET
    ? { 'x-vercel-protection-bypass': VERCEL_AUTOMATION_BYPASS_SECRET } : {};
  let web;
  try { web = await get(WEB_URL, { headers }); }
  catch { throw new Error('Web request failed or redirected. Check the Web URL and Vercel automation bypass configuration.'); }
  if (DEPLOY_ENVIRONMENT === 'staging' && [401, 403].includes(web.status)) throw new Error('Web is protected. Configure the optional staging automation bypass secret.');
  const html = await web.text();
  if (web.status !== 200 || !/Pyneath/i.test(html)) throw new Error('Web smoke verification failed.');
  const script = html.match(/<script\b[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["']/i)?.[1];
  if (!script) throw new Error('Web application entry script is missing.');
  const assetUrl = new URL(script, WEB_URL);
  if (assetUrl.origin !== new URL(WEB_URL).origin) throw new Error('Web script must come from the configured Web origin.');
  const asset = await get(assetUrl.href, { headers });
  if (!asset.ok || !(await asset.text()).includes(`${API_URL}/api/v1`)) throw new Error('Web build does not target the configured API.');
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
  if (checkCors) {
    const session = await get(`${API_URL}/api/v1/auth/session`, { headers: { origin: WEB_URL } });
    if (session.status !== 200 || session.headers.get('access-control-allow-origin') !== WEB_URL || session.headers.get('access-control-allow-credentials') !== 'true') {
      throw new Error('API CORS/session configuration does not allow the stable Web origin.');
    }
  }
}
module.exports = { waitForReadiness, smoke, scenarios };
if (require.main === module) {
  const candidate = process.argv[2] === 'candidate';
  const operation = process.argv[2] === 'ready' ? waitForReadiness(process.env.API_URL) :
    smoke(candidate ? { ...process.env, WEB_URL: process.env.VERCEL_DEPLOYMENT_URL } : process.env, fetch, { checkCors: !candidate });
  operation.then(() => {
    if (process.argv[2] !== 'ready' && !candidate && process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\n### Pyneath ${process.env.DEPLOY_ENVIRONMENT} smoke passed\n\n- Commit ${process.env.DEPLOY_SHA}\n- Web ${process.env.WEB_URL}\n- API ${process.env.API_URL}\n- Six showcase scenarios and unauthenticated guards verified.\n`);
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
