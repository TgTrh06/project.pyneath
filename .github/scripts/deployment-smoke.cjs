const fs = require('node:fs');

const samples = [
  'SAMPLE_CLEAN_XML',
  'SAMPLE_AMOUNT_MISMATCH_PDF',
  'SAMPLE_MISSING_SIG_XML',
  'SAMPLE_RISKY_MST_SCAN',
];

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

async function verifyWebTarget({ WEB_URL, API_URL }, get, { webAttempts = 6, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  let lastError;
  for (let attempt = 0; attempt < webAttempts; attempt++) {
    try {
      let web;
      try { web = await get(WEB_URL); }
      catch { throw new Error('Web request failed or redirected. Check the configured Web URL.'); }
      const html = await web.text();
      if (web.status !== 200 || !/Verune/i.test(html)) throw new Error('Web smoke verification failed.');
      const script = html.match(/<script\b[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["']/i)?.[1];
      if (!script) throw new Error('Web application entry script is missing.');
      const assetUrl = new URL(script, WEB_URL);
      if (assetUrl.origin !== new URL(WEB_URL).origin) throw new Error('Web script must come from the configured Web origin.');
      const asset = await get(assetUrl.href);
      if (!asset.ok) throw new Error(`Web entry script returned HTTP ${asset.status}.`);
      if (!(await asset.text()).includes(`${API_URL}/api/v1`)) throw new Error('Web build does not target the configured API.');
      return;
    } catch (error) {
      lastError = error;
      if (attempt + 1 < webAttempts) await pause(2000);
    }
  }
  throw lastError;
}

async function smoke({ WEB_URL, API_URL }, request = fetch, options = {}) {
  const get = (url, reqOptions = {}) => request(url, { signal: AbortSignal.timeout(10000), redirect: 'error', ...reqOptions });
  await verifyWebTarget({ WEB_URL, API_URL }, get, options);
  const response = await get(`${API_URL}/api/v1/demo/samples`);
  if (!response.ok) throw new Error('Demo samples request failed.');
  const data = await response.json();
  const items = Array.isArray(data) ? data : data.samples;
  const ids = new Set(items?.map(item => item.id));
  if (samples.some(id => !ids.has(id))) throw new Error('Demo samples are incomplete.');
  for (const [path, method, allowed] of [
    ['/expenses', 'GET', [401]],
    ['/audit-events', 'GET', [401]],
    ['/audit-events/verify', 'POST', [401, 403]],
    ['/auth/register', 'POST', [404]],
  ]) {
    const result = await get(`${API_URL}/api/v1${path}`, { method });
    if (!allowed.includes(result.status)) throw new Error(`Unauthenticated access was not rejected for ${path}.`);
  }
  const session = await get(`${API_URL}/api/v1/auth/session`, { headers: { origin: WEB_URL } });
  if (session.status !== 200 || session.headers.get('access-control-allow-origin') !== WEB_URL || session.headers.get('access-control-allow-credentials') !== 'true') {
    throw new Error('API CORS/session configuration does not allow the production Web origin.');
  }
}

module.exports = { waitForReadiness, smoke, samples };
if (require.main === module) {
  const operation = process.argv[2] === 'ready' ? waitForReadiness(process.env.API_URL) : smoke(process.env);
  operation.then(() => {
    if (process.argv[2] !== 'ready' && process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `\n### Verune production smoke passed\n\n- Commit ${process.env.DEPLOY_SHA}\n- Web ${process.env.WEB_URL}\n- API ${process.env.API_URL}\n- Four demo samples, CORS, disabled registration, and unauthenticated guards verified.\n`,
      );
    }
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
