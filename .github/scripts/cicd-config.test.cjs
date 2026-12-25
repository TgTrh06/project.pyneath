const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { validateDeploymentConfig } = require('./validate-deployment.cjs');
const { waitForReadiness, smoke, samples } = require('./deployment-smoke.cjs');
const { vercelArgs, runVercel } = require('./deploy-vercel.cjs');
const { railwayArgs, deployRailway, deployRailwayAll } = require('./deploy-railway.cjs');
const { deploymentSummary } = require('./deployment-summary.cjs');
const { branchRuleset, configureCicd } = require('./cicd-settings.cjs');

const sha = 'a'.repeat(40);
const configured = {
  DEPLOY_ENVIRONMENT: 'production',
  RAILWAY_ENVIRONMENT: 'production',
  RAILWAY_TOKEN: 'dummy',
  RAILWAY_PROJECT_ID: 'project',
  VERCEL_TOKEN: 'dummy',
  VERCEL_ORG_ID: 'org',
  VERCEL_PROJECT_ID: 'verune-project',
  WEB_URL: 'https://web.example.test',
  API_URL: 'https://api.example.test',
};

function smokeRequest(overrides = {}) {
  return async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url === configured.WEB_URL) {
      return new Response(overrides.web ?? '<title>Verune</title><script type="module" src="/assets/app.js"></script>');
    }
    if (url === `${configured.WEB_URL}/assets/app.js`) {
      return new Response(overrides.script ?? `const api="${configured.API_URL}/api/v1";`);
    }
    if (url.endsWith('/auth/session')) {
      return Response.json({}, {
        headers: {
          'access-control-allow-origin': overrides.origin ?? configured.WEB_URL,
          'access-control-allow-credentials': 'true',
        },
      });
    }
    if (url.endsWith('/demo/samples')) {
      return Response.json({ samples: (overrides.samples ?? samples).map(id => ({ id })) });
    }
    if (url.endsWith('/auth/register')) {
      return new Response('', { status: overrides.register ?? 404 });
    }
    return new Response('', { status: overrides.guard ?? (options.method === 'POST' ? 403 : 401) });
  };
}

test('deployment configuration accepts only production and validates URLs', () => {
  validateDeploymentConfig(configured);
  for (const key of Object.keys(configured)) {
    assert.throws(() => validateDeploymentConfig({ ...configured, [key]: '' }));
  }
  assert.throws(() => validateDeploymentConfig({ ...configured, DEPLOY_ENVIRONMENT: 'staging' }), /production/);
  assert.throws(() => validateDeploymentConfig({ ...configured, RAILWAY_ENVIRONMENT: 'staging' }), /production/);
  for (const value of ['http://api.example.test', 'https://api.example.test/', 'https://api.example.test/api/v1', 'https://u:p@api.example.test', 'https://api.example.test?x=y']) {
    assert.throws(() => validateDeploymentConfig({ ...configured, API_URL: value }));
  }
});

test('readiness retries connection failures and DOWN responses with a bounded deadline', async () => {
  let calls = 0;
  let pauses = 0;
  await waitForReadiness(configured.API_URL, {
    attempts: 3,
    pause: async () => { pauses++; },
    request: async () => {
      calls++;
      if (calls === 1) throw Error('starting');
      return Response.json({ status: calls === 3 ? 'UP' : 'DOWN' });
    },
  });
  assert.equal(calls, 3);
  assert.equal(pauses, 2);
  await assert.rejects(
    waitForReadiness(configured.API_URL, { attempts: 2, pause: async () => {}, request: async () => Response.json({ status: 'DOWN' }) }),
    /did not become ready/,
  );
});

test('smoke verifies web HTML, bundle API URL, all 4 demo samples, CORS and access guards', async () => {
  const fast = { webAttempts: 1, pause: async () => {} };
  await smoke(configured, smokeRequest(), fast);
  await assert.rejects(smoke(configured, smokeRequest({ web: 'unrelated' }), fast), /Web smoke/);
  await assert.rejects(smoke(configured, smokeRequest({ script: 'wrong API' }), fast), /does not target/);
  await assert.rejects(smoke(configured, smokeRequest({ web: 'Verune<script src="https://outside.example.test/app.js"></script>' }), fast), /configured Web origin/);
  await assert.rejects(smoke(configured, smokeRequest({ samples: samples.slice(1) }), fast), /incomplete/);
  await assert.rejects(smoke(configured, smokeRequest({ guard: 200 }), fast), /not rejected/);
  await assert.rejects(smoke(configured, smokeRequest({ register: 201 }), fast), /not rejected/);
  await assert.rejects(smoke(configured, smokeRequest({ origin: 'https://other.example.test' }), fast), /CORS/);
  await assert.rejects(smoke(configured, async () => { throw Error('redirect'); }, fast), /redirected/);

  // Retries transient CDN propagation 404 on fresh Vercel asset hash
  let assetCalls = 0;
  await smoke(
    configured,
    async (url, options) => {
      if (url === `${configured.WEB_URL}/assets/app.js` && ++assetCalls === 1) {
        return new Response('not propagated yet', { status: 404 });
      }
      return smokeRequest()(url, options);
    },
    { webAttempts: 2, pause: async () => {} },
  );
  assert.equal(assetCalls, 2);
});

test('Vercel targets production only and rejects staging or unsupported actions', () => {
  const env = { ...configured, DEPLOY_SHA: sha };
  assert.deepEqual(vercelArgs('pull', env), ['pull', '--yes', '--environment=production']);
  assert.deepEqual(vercelArgs('deploy', env), ['deploy', '--yes', '--build-env', `VITE_API_URL=${env.API_URL}/api/v1`, '--prod']);
  assert.throws(() => vercelArgs('alias', env), /action/);
  assert.throws(() => vercelArgs('deploy', { ...env, DEPLOY_ENVIRONMENT: 'staging' }), /production/);
  assert.throws(() => vercelArgs('deploy', configured), /verified commit/);

  const url = runVercel('deploy', env, (_cmd, args) => {
    assert.ok(!args.some(arg => arg.includes(env.VERCEL_TOKEN)));
    return { status: 0, stdout: 'https://verune-abc-team.vercel.app\n', stderr: '' };
  });
  assert.equal(url, 'https://verune-abc-team.vercel.app');
  assert.throws(() => runVercel('deploy', env, () => ({ status: 1, stdout: '', stderr: '' })), /failed/);
  assert.throws(() => runVercel('deploy', env, () => ({ status: 0, stdout: 'invalid', stderr: '' })), /did not return/);
});

test('Railway routes production agent-service and api and supports parallel deploy', async () => {
  const agentId = '11111111-1111-4111-8111-111111111111';
  const apiId = '22222222-2222-4222-8222-222222222222';
  const env = { ...configured, DEPLOY_SHA: sha };

  const agentArgs = railwayArgs('agent', env);
  const apiArgs = railwayArgs('api', env);
  assert.equal(agentArgs.upload[agentArgs.upload.indexOf('--service') + 1], 'agent-service');
  assert.equal(apiArgs.upload[apiArgs.upload.indexOf('--service') + 1], 'api');
  assert.throws(() => railwayArgs('database', env), /Invalid/);

  const outputs = {};
  const result = await deployRailwayAll(env, {
    output: (k, v) => { outputs[k] = v; },
    log: () => {},
    wait: async () => {},
    run: async args => {
      const svc = args[args.indexOf('--service') + 1];
      const id = svc === 'agent-service' ? agentId : apiId;
      if (args[0] === 'up') return { deploymentId: id };
      return [{ id, status: 'SUCCESS' }];
    },
  });
  assert.deepEqual(result, { agent: agentId, api: apiId });
  assert.deepEqual(outputs, { agent_deployment_id: agentId, api_deployment_id: apiId });
});

test('Railway parallel deploy records partial deployment IDs and surfaces failure', async () => {
  const agentId = '11111111-1111-4111-8111-111111111111';
  const apiId = '22222222-2222-4222-8222-222222222222';
  const env = { ...configured, DEPLOY_SHA: sha };
  const outputs = {};
  await assert.rejects(
    deployRailwayAll(env, {
      output: (k, v) => { outputs[k] = v; },
      log: () => {},
      wait: async () => {},
      run: async args => {
        const svc = args[args.indexOf('--service') + 1];
        const id = svc === 'agent-service' ? agentId : apiId;
        if (args[0] === 'up') return { deploymentId: id };
        return [{ id, status: svc === 'api' ? 'CRASHED' : 'SUCCESS' }];
      },
    }),
    /CRASHED/,
  );
  assert.equal(outputs.agent_deployment_id, agentId);
  assert.equal(outputs.api_deployment_id, apiId);

  await assert.rejects(
    deployRailway('api', env, {
      log: () => {},
      output: () => {},
      attempts: 2,
      wait: async () => {},
      run: async args => (args[0] === 'up' ? { deploymentId: apiId } : [{ id: 'older', status: 'SUCCESS' }]),
    }),
    /timeout/,
  );
});

test('unified workflow triggers only on main, separates manual E2E, and removes legacy files', () => {
  assert.equal(existsSync(resolve(__dirname, '../workflows/ci.yml')), false);
  assert.equal(existsSync(resolve(__dirname, '../workflows/cd.yml')), false);
  assert.equal(existsSync(resolve(__dirname, './verify-release.cjs')), false);
  assert.equal(existsSync(resolve(__dirname, './dispatch-cd.cjs')), false);
  assert.equal(existsSync(resolve(__dirname, './resolve-deployment.cjs')), false);

  const cicd = readFileSync(resolve(__dirname, '../workflows/ci-cd.yml'), 'utf8').replace(/\r\n/g, '\n');
  const e2e = readFileSync(resolve(__dirname, '../workflows/e2e.yml'), 'utf8').replace(/\r\n/g, '\n');

  assert.match(cicd, /push:\s+branches:\s+- main/);
  assert.ok(!cicd.includes('pull_request:'));
  assert.ok(!cicd.includes('develop'));
  assert.ok(!cicd.includes('staging'));
  assert.ok(cicd.includes('node-ci:'));
  assert.ok(cicd.includes('python-ci:'));
  assert.ok(cicd.includes('deploy:'));
  assert.ok(cicd.includes('needs: [node-ci, python-ci]'));
  assert.ok(cicd.includes('deploy-railway.cjs parallel'));
  assert.ok(cicd.includes('requirements-dev.txt'));
  assert.ok(cicd.includes('deployment-smoke.cjs ready'));
  assert.ok(cicd.includes('deploy-vercel.cjs deploy'));
  assert.ok(cicd.includes('deployment-summary.cjs'));

  assert.match(e2e, /on:\s+workflow_dispatch:/);
  assert.ok(!e2e.includes('push:'));
  assert.ok(e2e.includes('playwright test'));
  assert.ok(e2e.includes('requirements-dev.txt'));
});

test('deployment summary and vercel.json match simplified production-only setup', () => {
  const summary = deploymentSummary({
    ...configured,
    DEPLOY_SHA: sha,
    CI_RUN_URL: 'https://github.com/owner/app/actions/runs/1',
    RAILWAY_OUTCOME: 'failure',
    AGENT_DEPLOYMENT_ID: 'agent-id',
    API_DEPLOYMENT_ID: 'api-id',
    WEB_OUTCOME: 'skipped',
  });
  assert.match(summary, /Deployment production/);
  assert.match(summary, /Railway \(Agent \+ API\) \| failure \| agent: agent-id, api: api-id/);
  assert.match(summary, /No automatic database rollback/);
  assert.ok(!summary.includes(configured.RAILWAY_TOKEN));
  assert.ok(!summary.includes('Staging alias'));

  const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8'));
  assert.equal(vercel.git.deploymentEnabled, false);
});

test('main branch protection blocks deletion and force-push without PR or legacy status checks', async () => {
  const policy = branchRuleset();
  assert.equal(policy.name, 'Verune main protection');
  assert.deepEqual(policy.conditions.ref_name.include, ['refs/heads/main']);
  assert.deepEqual(policy.rules.map(r => r.type), ['deletion', 'non_fast_forward']);

  const calls = [];
  const result = await configureCicd({
    repository: 'owner/app',
    api: async (endpoint, method = 'GET', body) => {
      calls.push({ endpoint, method, body });
      if (endpoint.endsWith('/rulesets') && method === 'GET') return [];
      if (endpoint.endsWith('/deployment-branch-policies') && method === 'GET') {
        return { branch_policies: [{ id: 8, name: 'develop', type: 'branch' }] };
      }
      return { id: 1, name: body?.name, enforcement: body?.enforcement };
    },
  });
  assert.equal(result.name, 'Verune main protection');
  assert.ok(calls.some(c => c.endpoint.endsWith('/environments/production/deployment-branch-policies') && c.method === 'POST' && c.body.name === 'main'));
  assert.ok(calls.some(c => c.endpoint.endsWith('/environments/production/deployment-branch-policies/8') && c.method === 'DELETE'));
  assert.ok(!calls.some(c => c.endpoint.includes('staging')));
});
