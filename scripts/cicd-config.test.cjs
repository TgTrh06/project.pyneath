const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const resolveDeployment = require('../.github/scripts/resolve-deployment.cjs');
const { validateDeploymentConfig } = require('../.github/scripts/validate-deployment.cjs');
const { waitForReadiness, smoke, scenarios } = require('../.github/scripts/deployment-smoke.cjs');
const { vercelArgs } = require('../.github/scripts/deploy-vercel.cjs');
const sha = 'a'.repeat(40), repo = {owner:'owner',repo:'app'};
function resolverFixture(branch='develop',eventName='workflow_run') {
  const outputs = {};
  const run = {conclusion:'success',event:'push',head_branch:branch,head_sha:sha,head_repository:{full_name:'owner/app'}};
  const context = {eventName,repo,ref:`refs/heads/${branch}`,sha,payload:{workflow_run:run}};
  const github = {rest:{git:{getRef:async args=>{assert.equal(args.ref,`heads/${branch}`);return {data:{object:{sha}}};}},actions:{listWorkflowRuns:()=>{}}},paginate:async(_method,args)=>{
    assert.equal(args.workflow_id,'ci.yml');assert.equal(args.head_sha,sha);assert.equal(args.status,'success');return [run];
  }};
  const core = {info:()=>{},setOutput:(name,value)=>{outputs[name]=value;}};
  return {github,context,core,outputs,run};
}
for (const [branch,environment] of [['develop','staging'],['main','production']]) {
  for (const event of ['workflow_run','workflow_dispatch']) test(`${event} maps ${branch} to ${environment} and uses the verified SHA`,async()=>{
    const fixture=resolverFixture(branch,event);await resolveDeployment(fixture);assert.deepEqual(fixture.outputs,{branch,environment,sha,api_service:environment==='staging'?'api-staging':'api',agent_service:environment==='staging'?'agent-service-staging':'agent-service'});
  });
}
test('failed, cancelled and PR CI never produce a deployment target',async()=>{
 for(const changes of [{conclusion:'failure'},{conclusion:'cancelled'},{event:'pull_request'}]){
  const fixture=resolverFixture();Object.assign(fixture.run,changes);await resolveDeployment(fixture);assert.deepEqual(fixture.outputs,{});
 }
});
test('unsupported branches, foreign repositories and malformed SHAs are rejected',async()=>{
 await assert.rejects(resolveDeployment(resolverFixture('feat/test')),/limited/);
 const foreign=resolverFixture();foreign.run.head_repository.full_name='outside/fork';await assert.rejects(resolveDeployment(foreign),/repository/);
 const malformed=resolverFixture();malformed.run.head_sha='bad';await assert.rejects(resolveDeployment(malformed),/commit/);
});
test('manual deployment requires successful branch CI for the exact SHA',async()=>{
 const fixture=resolverFixture('develop','workflow_dispatch');fixture.github.paginate=async()=>[];
 await assert.rejects(resolveDeployment(fixture),/exact branch commit/);
 for(const changes of [{head_sha:'b'.repeat(40)},{event:'pull_request'},{head_branch:'main'},{head_repository:{full_name:'outside/fork'}}]){
  fixture.github.paginate=async()=>[{...fixture.run,...changes}];await assert.rejects(resolveDeployment(fixture),/exact branch commit/);
 }
});
test('a superseded CI commit is skipped',async()=>{
 const fixture=resolverFixture();fixture.github.rest.git.getRef=async()=>({data:{object:{sha:'b'.repeat(40)}}});await resolveDeployment(fixture);assert.deepEqual(fixture.outputs,{});
});
const configured = {DEPLOY_ENVIRONMENT:'staging',RAILWAY_ENVIRONMENT:'staging',RAILWAY_TOKEN:'dummy',RAILWAY_PROJECT_ID:'project',VERCEL_TOKEN:'dummy',VERCEL_ORG_ID:'org',VERCEL_PROJECT_ID:'pyneath-project',WEB_URL:'https://web.example.test',API_URL:'https://api.example.test'};
test('deployment configuration fails before cloud commands on missing settings or mismatched targets',()=>{
 validateDeploymentConfig(configured);
 for(const key of Object.keys(configured))assert.throws(()=>validateDeploymentConfig({...configured,[key]:''}));
 assert.throws(()=>validateDeploymentConfig({...configured,RAILWAY_ENVIRONMENT:'production'}),/does not match/);
 for(const value of ['http://api.example.test','https://api.example.test/','https://api.example.test/api/v1','https://u:p@api.example.test','https://api.example.test?x=y'])assert.throws(()=>validateDeploymentConfig({...configured,API_URL:value}));
});
test('readiness retries connection failures and DOWN responses with a bounded deadline',async()=>{
 let calls=0,pauses=0;
 await waitForReadiness(configured.API_URL,{attempts:3,pause:async()=>{pauses++;},request:async()=>{
  calls++;if(calls===1)throw Error('starting');return Response.json({status:calls===3?'UP':'DOWN'});
 }});assert.equal(calls,3);assert.equal(pauses,2);
 await assert.rejects(waitForReadiness(configured.API_URL,{attempts:2,pause:async()=>{},request:async()=>Response.json({status:'DOWN'})}),/did not become ready/);
});
function smokeRequest(overrides={}) {
 return async(url,options)=>{
  assert.equal(options.redirect,'error');
  if(url===configured.WEB_URL)return new Response(overrides.web??'<title>Pyneath</title>');
  if(url.endsWith('/showcase/scenarios'))return Response.json({scenarios:(overrides.scenarios??scenarios).map(id=>({id}))});
  return new Response('',{status:overrides.guard??(options.method==='POST'?403:401)});
 };
}
test('smoke uses only configured URLs and checks web, every sample and access guards',async()=>{
 await smoke(configured,smokeRequest());
 await assert.rejects(smoke(configured,smokeRequest({web:'unrelated'})),/Web smoke/);
 await assert.rejects(smoke(configured,smokeRequest({scenarios:scenarios.slice(1)})),/incomplete/);
 await assert.rejects(smoke(configured,smokeRequest({guard:200})),/not rejected/);
});
test('workflow wiring preserves CI gates and deploys serially through one scoped environment',()=>{
 const ci=readFileSync(resolve(__dirname,'../.github/workflows/ci.yml'),'utf8');
 const cd=readFileSync(resolve(__dirname,'../.github/workflows/cd.yml'),'utf8').replace(/\r\n/g,'\n');
 assert.match(ci,/pull_request:\s+branches:\s+- main\s+- develop/);
 for(const job of ['lint-build-security','agent-ocr-tests','web-unit-tests','api-postgres-tests','e2e-live-stack'])assert.ok(ci.includes(`${job}:`));
 assert.match(cd,/branches: \[develop, main\]/);
 assert.ok(cd.includes('group: cd-${{ github.event.workflow_run.head_branch || github.ref_name }}'));
 assert.ok(cd.includes('name: ${{ needs.resolve.outputs.environment }}'));
 assert.ok(cd.includes('ref: ${{ needs.resolve.outputs.sha }}'));
 assert.ok(cd.includes('VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}'));
 assert.ok(cd.includes('RAILWAY_API_SERVICE: ${{ needs.resolve.outputs.api_service }}'));
 assert.ok(cd.includes('RAILWAY_AGENT_SERVICE: ${{ needs.resolve.outputs.agent_service }}'));
 assert.ok(cd.includes('api_service: ${{ steps.target.outputs.api_service }}'));
 assert.ok(cd.includes('agent_service: ${{ steps.target.outputs.agent_service }}'));
 assert.ok(!cd.includes('--token='));assert.ok(!cd.includes("|| 'production'"));
 const positions=['--service "$RAILWAY_AGENT_SERVICE"','--service "$RAILWAY_API_SERVICE"','deployment-smoke.cjs ready','deploy-vercel.cjs pull','deploy-vercel.cjs deploy','deployment-smoke.cjs\n'].map(text=>cd.indexOf(text));
 assert.ok(positions.every((position,i)=>position>=0&&(i===0||position>positions[i-1])));
 assert.ok(!cd.includes(' -c'));assert.ok(!cd.includes('--detach'));
 assert.ok(!cd.includes('vercel deploy --prod'));
 assert.ok(cd.includes("needs.resolve.outputs.environment == 'staging' && secrets.VERCEL_AUTOMATION_BYPASS_SECRET"));
 assert.ok(!cd.includes('api-production-f39495da'));assert.ok(!cd.includes('https://pyneath.vercel.app'));
});


test('deployment rechecks the branch after environment approval or queueing',async()=>{
 const fixture=resolverFixture();
 await resolveDeployment.ensureCurrentHead({...fixture,branch:'develop',sha});
 fixture.github.rest.git.getRef=async()=>({data:{object:{sha:'b'.repeat(40)}}});
 await assert.rejects(resolveDeployment.ensureCurrentHead({...fixture,branch:'develop',sha}),/Branch changed/);
});


test('develop uses Preview with develop-specific settings and Git metadata',()=>{
 const env={...configured,DEPLOY_SHA:sha};
 assert.deepEqual(vercelArgs('pull',env),['pull','--yes','--environment=preview','--git-branch=develop']);
 const args=vercelArgs('deploy',env);
 assert.ok(args.includes('--environment=preview'));
 assert.ok(args.includes('githubDeployment=1'));
 assert.ok(args.includes('githubCommitRef=develop'));
 assert.ok(args.includes(`githubCommitSha=${sha}`));
 assert.ok(args.includes(`VITE_API_URL=${configured.API_URL}/api/v1`));
 assert.ok(!args.includes('--prod'));
 assert.ok(!args.some(arg=>arg.includes('environment=production')));
 assert.ok(!args.some(arg=>arg.includes(configured.VERCEL_TOKEN)));
});
test('main retains Production deployment on the same project',()=>{
 const env={...configured,DEPLOY_ENVIRONMENT:'production',DEPLOY_SHA:sha};
 assert.deepEqual(vercelArgs('pull',env),['pull','--yes','--environment=production']);
 assert.deepEqual(vercelArgs('deploy',env),['deploy','--yes','--build-env',`VITE_API_URL=${env.API_URL}/api/v1`,'--prod']);
});
test('Vercel never defaults to production for invalid inputs',()=>{
 for(const DEPLOY_ENVIRONMENT of ['', 'preview', 'develop', 'other', 'constructor', '__proto__'])assert.throws(()=>vercelArgs('deploy',{...configured,DEPLOY_ENVIRONMENT,DEPLOY_SHA:sha}));
 assert.throws(()=>vercelArgs('deploy',configured),/verified commit/);
 assert.throws(()=>vercelArgs('promote',configured),/action/);
});
test('optional Preview bypass stays on the Web request and cannot reach API or production',async()=>{
 for(const environment of ['staging','production']){
  const requests=[];
  await smoke({...configured,DEPLOY_ENVIRONMENT:environment,VERCEL_AUTOMATION_BYPASS_SECRET:'test-only-bypass'},async(url,options)=>{
   requests.push({url,options});return smokeRequest()(url,options);
  });
  assert.equal(requests[0].options.headers['x-vercel-protection-bypass'],environment==='staging'?'test-only-bypass':undefined);
  for(const request of requests.slice(1))assert.equal(request.options.headers,undefined);
 }
});
test('protected Preview gives actionable failure without leaking its bypass secret',async()=>{
 await assert.rejects(smoke({...configured,VERCEL_AUTOMATION_BYPASS_SECRET:'test-only-bypass'},async()=>new Response('',{status:401})),error=>error.message.includes('protected')&&!error.message.includes('test-only-bypass'));
});
