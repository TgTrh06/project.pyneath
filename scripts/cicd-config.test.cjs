const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const resolveDeployment = require('../.github/scripts/resolve-deployment.cjs');
const { validateDeploymentConfig } = require('../.github/scripts/validate-deployment.cjs');
const { waitForReadiness, smoke, scenarios } = require('../.github/scripts/deployment-smoke.cjs');
const { vercelArgs, runVercel } = require('../.github/scripts/deploy-vercel.cjs');
const dispatchCd = require('../.github/scripts/dispatch-cd.cjs');
const { verifyStagingEvidence, verifyReleasePolicy } = require('../.github/scripts/verify-release.cjs');
const { railwayArgs, deployRailway } = require('../.github/scripts/deploy-railway.cjs');
const { deploymentSummary } = require('../.github/scripts/deployment-summary.cjs');
const { branchRuleset, configureCicd, requiredChecks } = require('./cicd-settings.cjs');
const sha = 'a'.repeat(40), repo = {owner:'owner',repo:'app'};
function resolverFixture(branch='develop',eventName='workflow_dispatch') {
  const outputs = {};
  const run = {status:'completed',conclusion:'success',path:'.github/workflows/ci.yml',html_url:'https://github.com/owner/app/actions/runs/123',event:'push',head_branch:branch,head_sha:sha,head_repository:{full_name:'owner/app'}};
  const context = {eventName,repo,runId:123,serverUrl:'https://github.com',ref:`refs/heads/${branch}`,sha,payload:{inputs:{ci_run_id:'123'}}};
  const deployment = {id:45,sha,ref:'develop',environment:'staging',task:'deploy',performed_via_github_app:{slug:'github-actions'}};
  const cdRun = { ...run, path:'.github/workflows/cd.yml', event:'workflow_dispatch', head_branch:'develop' };
  const successStatus = {state:'success',log_url:'https://github.com/owner/app/actions/runs/456/job/789'};
  const github = {rest:{git:{getRef:async args=>{assert.equal(args.ref,`heads/${branch}`);return {data:{object:{sha}}};},getCommit:async()=>({data:{tree:{sha:'tree'}}})},actions:{listWorkflowRuns:()=>{},getWorkflowRun:async args=>({data:args.run_id===456?cdRun:run})},repos:{listDeployments:()=>{},listDeploymentStatuses:()=>{}}},paginate:async(_method,args)=>{
    if(args.environment==='staging')return [deployment];
    if(args.deployment_id)return [successStatus];
    assert.equal(args.workflow_id,'ci.yml');assert.equal(args.head_sha,sha);assert.equal(args.status,'success');return [run];
  }};
  const core = {info:()=>{},setOutput:(name,value)=>{outputs[name]=value;}};
  return {github,context,core,outputs,run,deployment,cdRun,successStatus};
}
for (const [branch,environment] of [['develop','staging'],['main','production']]) {
  for (const manual of [true,false]) test(`${manual?'manual recovery':'CI dispatch'} maps ${branch} to ${environment} and uses the verified SHA`,async()=>{
    const fixture=resolverFixture(branch);if(manual)fixture.context.payload.inputs={};
    await resolveDeployment(fixture);assert.deepEqual(fixture.outputs,{...(environment==='production'?{staging_sha:sha}:{}),branch,environment,sha,api_service:environment==='staging'?'api-staging':'api',agent_service:environment==='staging'?'agent-service-staging':'agent-service',ci_run_url:fixture.run.html_url});
  });
}
test('failed, cancelled and PR CI never produce a deployment target',async()=>{
 for(const changes of [{conclusion:'failure'},{conclusion:'cancelled'},{event:'pull_request'}]){
  const fixture=resolverFixture();Object.assign(fixture.run,changes);await assert.rejects(resolveDeployment(fixture));assert.deepEqual(fixture.outputs,{});
 }
});
test('unsupported branches, foreign repositories and malformed SHAs are rejected',async()=>{
 await assert.rejects(resolveDeployment(resolverFixture('feat/test')),/limited/);
 const foreign=resolverFixture();foreign.run.head_repository.full_name='outside/fork';await assert.rejects(resolveDeployment(foreign),/repository/);
 const malformed=resolverFixture();malformed.context.sha='bad';await assert.rejects(resolveDeployment(malformed),/commit/);
});
test('manual deployment requires successful branch CI for the exact SHA',async()=>{
 const fixture=resolverFixture('develop','workflow_dispatch');fixture.context.payload.inputs={};fixture.github.paginate=async()=>[];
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
  if(url===configured.WEB_URL)return new Response(overrides.web??'<title>Pyneath</title><script type="module" src="/assets/app.js"></script>');
  if(url===`${configured.WEB_URL}/assets/app.js`)return new Response(overrides.script??`const api="${configured.API_URL}/api/v1";`);
  if(url.endsWith('/auth/session'))return Response.json({}, {headers:{'access-control-allow-origin':overrides.origin??configured.WEB_URL,'access-control-allow-credentials':'true'}});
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
 assert.ok(!cd.includes('workflow_run:'));
 assert.ok(cd.includes('ci_run_id:'));
 assert.ok(cd.includes('expected_sha:'));
 assert.ok(cd.includes('group: cd-${{ github.ref_name }}'));
 assert.ok(ci.includes("github.event_name == 'push' && (github.ref == 'refs/heads/develop' || github.ref == 'refs/heads/main')"));
 assert.ok(ci.includes('needs: [release-policy, lint-build-security, agent-ocr-tests, web-unit-tests, api-postgres-tests, e2e-live-stack]'));
 assert.ok(ci.includes('actions: write'));
 assert.ok(cd.includes('name: ${{ needs.resolve.outputs.environment }}'));
 assert.ok(cd.includes('ref: ${{ needs.resolve.outputs.sha }}'));
 assert.ok(cd.includes('VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}'));
 assert.ok(cd.includes('RAILWAY_API_SERVICE: ${{ needs.resolve.outputs.api_service }}'));
 assert.ok(cd.includes('RAILWAY_AGENT_SERVICE: ${{ needs.resolve.outputs.agent_service }}'));
 assert.ok(cd.includes('api_service: ${{ steps.target.outputs.api_service }}'));
 assert.ok(cd.includes('agent_service: ${{ steps.target.outputs.agent_service }}'));
 assert.ok(!cd.includes('--token='));assert.ok(!cd.includes("|| 'production'"));
 const positions=['deploy-railway.cjs agent','deploy-railway.cjs api','deployment-smoke.cjs ready','deploy-vercel.cjs pull','deploy-vercel.cjs deploy','deployment-smoke.cjs candidate','deploy-vercel.cjs alias','deployment-smoke.cjs\n'].map(text=>cd.indexOf(text));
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
  assert.equal(requests[1].options.headers['x-vercel-protection-bypass'],environment==='staging'?'test-only-bypass':undefined);
  for(const request of requests.filter(item=>item.url.startsWith(configured.API_URL)))assert.equal(request.options.headers?.['x-vercel-protection-bypass'],undefined);
 }
});
test('protected Preview gives actionable failure without leaking its bypass secret',async()=>{
 await assert.rejects(smoke({...configured,VERCEL_AUTOMATION_BYPASS_SECRET:'test-only-bypass'},async()=>new Response('',{status:401})),error=>error.message.includes('protected')&&!error.message.includes('test-only-bypass'));
});

test('CI handoff waits for aggregate success and never treats running CI as passed',async()=>{
 const fixture=resolverFixture();let calls=0,pauses=0;
 fixture.github.rest.actions.getWorkflowRun=async()=>({data:{...fixture.run,status:++calls===3?'completed':'in_progress'}});
 await resolveDeployment({...fixture,pause:async()=>{pauses++;},attempts:3});
 assert.equal(calls,3);assert.equal(pauses,2);assert.equal(fixture.outputs.sha,sha);
 const pending=resolverFixture();pending.run.status='in_progress';
 await assert.rejects(resolveDeployment({...pending,pause:async()=>{},attempts:2}),/timeout/);
 assert.deepEqual(pending.outputs,{});
});

test('dispatch races, mismatched CI workflow and invalid run IDs cannot deploy',async()=>{
 const moved=resolverFixture();moved.context.payload.inputs.expected_sha='b'.repeat(40);await resolveDeployment(moved);assert.deepEqual(moved.outputs,{});
 const other=resolverFixture();other.run.path='.github/workflows/other.yml';await assert.rejects(resolveDeployment(other),/workflow/);
 for(const id of ['0','-1','123x','99999999999999999999']){
  const invalid=resolverFixture();invalid.context.payload.inputs.ci_run_id=id;await assert.rejects(resolveDeployment(invalid),/CI run ID/);
 }
 await assert.rejects(resolveDeployment(resolverFixture('develop','workflow_run')),/Unsupported/);
});

test('automatic dispatch carries the exact CI identity, skips old HEAD and excludes PRs',async()=>{
 const fixture=resolverFixture('develop','push');let requested;
 fixture.github.rest.actions.createWorkflowDispatch=async args=>{requested=args;};
 assert.equal(await dispatchCd(fixture),true);
 assert.deepEqual(requested,{...repo,workflow_id:'cd.yml',ref:'develop',inputs:{ci_run_id:'123',expected_sha:sha}});
 requested=undefined;fixture.github.rest.git.getRef=async()=>({data:{object:{sha:'b'.repeat(40)}}});
 assert.equal(await dispatchCd(fixture),false);assert.equal(requested,undefined);
 fixture.context.eventName='pull_request';await assert.rejects(dispatchCd(fixture),/pushes/);
 fixture.context.eventName='push';fixture.context.ref='refs/heads/codex/feature';await assert.rejects(dispatchCd(fixture),/pushes/);
});

test('release evidence matches full trees across merge SHAs and retains historical successful staging',async()=>{
 const fixture=resolverFixture('main');fixture.deployment.sha='b'.repeat(40);
 fixture.cdRun.head_sha=fixture.deployment.sha;
 fixture.github.paginate=async(_method,args)=>args.environment?[fixture.deployment]:[{state:'inactive'},fixture.successStatus];
 const evidence=await verifyStagingEvidence({...fixture,sha});assert.equal(evidence.stagingSha,'b'.repeat(40));
 fixture.github.rest.git.getCommit=async args=>({data:{tree:{sha:args.commit_sha===sha?'release-tree':'different-tree'}}});
 await assert.rejects(verifyStagingEvidence({...fixture,sha}),/complete release tree/);
});

test('failed, pending, foreign and non-develop deployments are not staging proof',async()=>{
 for(const statuses of [[{state:'failure'},{state:'success'}],[{state:'pending'}],[{state:'inactive'}]]){
  const fixture=resolverFixture('main');fixture.github.paginate=async(_method,args)=>args.environment?[fixture.deployment]:statuses;
  await assert.rejects(verifyStagingEvidence({...fixture,sha}),/No successful staging/);
 }
 for(const change of [{ref:'codex/feature'},{environment:'production'},{performed_via_github_app:{slug:'other-app'}},{task:'custom'}]){
  const fixture=resolverFixture('main');Object.assign(fixture.deployment,change);
  await assert.rejects(verifyStagingEvidence({...fixture,sha}),/No successful staging/);
 }
});

test('production PRs must originate in this repository develop and have staged content',async()=>{
 const fixture=resolverFixture('main','pull_request');
 fixture.context.payload.pull_request={base:{ref:'main'},head:{ref:'develop',sha,repo:{full_name:'owner/app'}}};
 assert.equal((await verifyReleasePolicy(fixture)).stagingSha,sha);
 fixture.context.payload.pull_request.head.ref='feat/bypass';await assert.rejects(verifyReleasePolicy(fixture),/must come from develop/);
 fixture.context.payload.pull_request.head.ref='develop';fixture.context.payload.pull_request.head.repo.full_name='outside/fork';
 await assert.rejects(verifyReleasePolicy(fixture),/must come from develop/);
 const feature=resolverFixture('develop','push');assert.equal(await verifyReleasePolicy(feature),undefined);
});

test('Actions bot deployments with a null app field require their successful matching CD run',async()=>{
 const fixture=resolverFixture('main');
 fixture.deployment.performed_via_github_app=null;
 fixture.deployment.creator={login:'github-actions[bot]',id:41898282,type:'Bot'};
 assert.equal((await verifyStagingEvidence({...fixture,sha})).deploymentId,45);
 for(const change of [{conclusion:'failure'},{status:'in_progress'},{path:'.github/workflows/ci.yml'},{head_branch:'main'},{head_sha:'b'.repeat(40)},{head_repository:{full_name:'outside/fork'}},{event:'pull_request'}]){
  const previous={...fixture.cdRun};Object.assign(fixture.cdRun,change);
  await assert.rejects(verifyStagingEvidence({...fixture,sha}),/No successful staging/);
  Object.assign(fixture.cdRun,previous);
 }
 fixture.deployment.creator.id=123;
 await assert.rejects(verifyStagingEvidence({...fixture,sha}),/No successful staging/);
});

test('staging success without an in-repository CD run URL is not release evidence',async()=>{
 for(const url of [undefined,'https://outside.test/owner/app/actions/runs/456','https://github.com/outside/fork/actions/runs/456','https://github.com/owner/app/actions/runs/456?other=1']){
  const fixture=resolverFixture('main');fixture.successStatus.log_url=url;
  await assert.rejects(verifyStagingEvidence({...fixture,sha}),/No successful staging/);
 }
});

test('Railway routing scopes uploads and polls the exact returned deployment until runtime success',async()=>{
 const deploymentId='12345678-1234-4234-8234-123456789abc';
 for(const environment of ['staging','production'])for(const kind of ['agent','api']){
  const env={...configured,DEPLOY_SHA:sha,DEPLOY_ENVIRONMENT:environment,RAILWAY_ENVIRONMENT:environment};
  const args=railwayArgs(kind,env);const selected=kind==='agent'?'agent-service':'api';
  assert.equal(args.upload[args.upload.indexOf('--service')+1],selected+(environment==='staging'?'-staging':''));
  assert.ok(args.upload.includes('--detach'));assert.ok(args.list.includes('list'));
  const outputs={};let polls=0,waits=0;
  const result=await deployRailway(kind,env,{output:(key,value)=>{outputs[key]=value;},log:()=>{},wait:async()=>{waits++;},run:async command=>{
   if(command[0]==='up')return {deploymentId};
   polls++;return [{id:'older-success',status:'SUCCESS'},{id:deploymentId,status:polls===1?'BUILDING':polls===2?'DEPLOYING':'SUCCESS'}];
  }});
  assert.equal(result,deploymentId);assert.equal(polls,3);assert.equal(waits,2);assert.equal(outputs.deployment_id,deploymentId);
 }
});

test('Railway runtime crash and timeout stop deployment even when another release is healthy',async()=>{
 const deploymentId='12345678-1234-4234-8234-123456789abc';const env={...configured,DEPLOY_SHA:sha};
 for(const status of ['CRASHED','FAILED','REMOVED','SKIPPED']){
  await assert.rejects(deployRailway('api',env,{log:()=>{},output:()=>{},run:async args=>args[0]==='up'?{deploymentId}:[{id:deploymentId,status}]}),new RegExp(status));
 }
 await assert.rejects(deployRailway('api',env,{log:()=>{},output:()=>{},attempts:2,wait:async()=>{},run:async args=>args[0]==='up'?{deploymentId}:[{id:'older-success',status:'SUCCESS'}]}),/timeout/);
 assert.throws(()=>railwayArgs('database',env),/Invalid/);
});

test('Vercel branch alias updates only staging and reject production domains or foreign URLs',()=>{
 const env={...configured,WEB_URL:'https://app-git-develop-team.vercel.app',VERCEL_DEPLOYMENT_URL:'https://app-abc-team.vercel.app'};
 assert.deepEqual(vercelArgs('alias',env),['alias','set',env.VERCEL_DEPLOYMENT_URL,'app-git-develop-team.vercel.app','--scope',env.VERCEL_ORG_ID]);
 assert.throws(()=>vercelArgs('alias',{...env,DEPLOY_ENVIRONMENT:'production'}),/limited to staging/);
 for(const changes of [{WEB_URL:'https://app.vercel.app'},{VERCEL_DEPLOYMENT_URL:'https://outside.example.test'},{VERCEL_DEPLOYMENT_URL:'https://other-abc.vercel.app'},{VERCEL_DEPLOYMENT_URL:'https://app-abc.vercel.app/?x=y'}])assert.throws(()=>vercelArgs('alias',{...env,...changes}),/Invalid staging/);
});

test('Vercel output records the actual candidate and treats failed CLI exit as failure',()=>{
 const env={...configured,DEPLOY_SHA:sha};
 const url=runVercel('deploy',env,(_command,args)=>{
  assert.ok(!args.some(arg=>arg.includes(env.VERCEL_TOKEN)));
  return {status:0,stdout:'https://app-abc-team.vercel.app\n',stderr:''};
 });
 assert.equal(url,'https://app-abc-team.vercel.app');
 assert.throws(()=>runVercel('deploy',env,()=>({status:1,stdout:'',stderr:''})),/failed/);
 assert.throws(()=>runVercel('deploy',env,()=>({status:0,stdout:'not a deployment URL',stderr:''})),/did not return/);
});

test('smoke detects wrong frontend API builds, foreign assets, CORS errors and protected redirects',async()=>{
 await assert.rejects(smoke(configured,smokeRequest({script:'wrong API'})),/does not target/);
 await assert.rejects(smoke(configured,smokeRequest({web:'Pyneath<script src="https://outside.example.test/app.js"></script>'})),/configured Web origin/);
 await assert.rejects(smoke(configured,smokeRequest({origin:'https://other.example.test'})),/CORS/);
 await assert.rejects(smoke(configured,async()=>{throw Error('redirect');}),/redirected/);
 await smoke(configured,smokeRequest({origin:'https://not-the-stable-origin.example.test'}),{checkCors:false});
});

test('deployment summary preserves partial failures and IDs for manual recovery',()=>{
 const summary=deploymentSummary({...configured,DEPLOY_SHA:sha,AGENT_OUTCOME:'success',AGENT_DEPLOYMENT_ID:'agent-id',API_OUTCOME:'failure',API_DEPLOYMENT_ID:'api-id',WEB_OUTCOME:'skipped'});
 assert.match(summary,/Agent \| success \| agent-id/);assert.match(summary,/API \| failure \| api-id/);assert.match(summary,/Web \| skipped/);
 assert.match(summary,/No automatic database rollback/);assert.ok(!summary.includes(configured.RAILWAY_TOKEN));
 const vercel=JSON.parse(readFileSync(resolve(__dirname,'../vercel.json'),'utf8'));assert.equal(vercel.git.deploymentEnabled,false);
});

test('delivery rules require all CI checks, strict updates and PRs without Admin bypass',()=>{
 for(const branch of ['develop','main']){
  const policy=branchRuleset(branch,15368);
  assert.deepEqual(policy.bypass_actors,[]);
  assert.deepEqual(policy.conditions.ref_name.include,[`refs/heads/${branch}`]);
  assert.ok(policy.rules.some(rule=>rule.type==='deletion'));assert.ok(policy.rules.some(rule=>rule.type==='non_fast_forward'));
  const checks=policy.rules.find(rule=>rule.type==='required_status_checks').parameters;
  assert.equal(checks.strict_required_status_checks_policy,true);assert.equal(checks.required_status_checks.length,6);
  assert.ok(checks.required_status_checks.every(check=>check.integration_id===15368));
  assert.ok(requiredChecks.includes('Release policy'));
  const pr=policy.rules.find(rule=>rule.type==='pull_request').parameters;
  assert.equal(pr.required_approving_review_count,0);
  assert.deepEqual(pr.allowed_merge_methods,branch==='main'?['merge']:['merge','squash']);
 }
});

test('GitHub settings apply exact environment branches and update existing rules idempotently',async()=>{
 const calls=[];
 const result=await configureCicd({repository:'owner/app',integrationId:15368,api:async(endpoint,method='GET',body)=>{
  calls.push({endpoint,method,body});
  if(endpoint.endsWith('/rulesets')&&method==='GET')return [{id:7,name:'Pyneath develop delivery'}];
  if(endpoint.endsWith('/deployment-branch-policies')&&method==='GET')return {branch_policies:[{id:8,name:'*',type:'branch'}]};
  return {id:7,name:body?.name,enforcement:body?.enforcement};
 }});
 assert.equal(result.length,2);
 assert.ok(calls.some(call=>call.endpoint.endsWith('/rulesets/7')&&call.method==='PUT'));
 for(const [environment,branch] of [['staging','develop'],['production','main']]){
  assert.ok(calls.some(call=>call.endpoint.endsWith(`/environments/${environment}/deployment-branch-policies`)&&call.method==='POST'&&call.body.name===branch));
  assert.ok(calls.some(call=>call.endpoint.endsWith(`/environments/${environment}/deployment-branch-policies/8`)&&call.method==='DELETE'));
 }
 assert.ok(!calls.some(call=>/secrets|variables/.test(call.endpoint)));
});
