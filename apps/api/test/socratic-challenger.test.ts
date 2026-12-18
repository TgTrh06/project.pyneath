import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { ACCOUNT_PROVISIONING } from '../src/modules/identity/public-api';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/identity.ports';
import { SOCRATIC_REPOSITORY } from '../src/modules/socratic/application/socratic.ports';
import { SocraticService } from '../src/modules/socratic/application/socratic.service';
import { HttpSocraticAgentClient } from '../src/modules/socratic/infrastructure/socratic-agent.client';
import {
  SEED_CONCEPTS,
  SEED_EDGES,
  SEED_MISCONCEPTIONS,
  SEED_PROBLEMS,
} from '../src/modules/socratic/infrastructure/socratic.catalog';
import { clampMastery, computeBktTrace } from '../src/modules/socratic/domain/socratic.types';
import {
  MemoryIdentityAndProvisioning,
  MemorySocraticRepository,
  MemoryUnitOfWork,
} from './helpers/socratic-fixtures';

const origin = 'http://127.0.0.1:5173';

test('catalog KG DAG has 18 concepts, 0 cycles, valid BKT params, and valid problem references', () => {
  assert.equal(SEED_CONCEPTS.length, 18);
  assert.ok(SEED_PROBLEMS.length >= 24);
  assert.ok(SEED_MISCONCEPTIONS.length >= 18);

  const ids = new Set(SEED_CONCEPTS.map(c => c.id));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const c of SEED_CONCEPTS) {
    inDegree.set(c.id, 0);
    adj.set(c.id, []);
    assert.ok(c.bktParams.pG > 0 && c.bktParams.pG < 0.5);
    assert.ok(c.bktParams.pS > 0 && c.bktParams.pS < 0.5);
    assert.ok(c.bktParams.pG + c.bktParams.pS < 1);
  }
  for (const e of SEED_EDGES) {
    assert.ok(ids.has(e.fromConceptId));
    assert.ok(ids.has(e.toConceptId));
    adj.get(e.fromConceptId)!.push(e.toConceptId);
    inDegree.set(e.toConceptId, (inDegree.get(e.toConceptId) ?? 0) + 1);
  }
  const queue = [...inDegree.entries()].filter(([, d]) => d === 0).map(([id]) => id);
  let visited = 0;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited += 1;
    for (const nxt of adj.get(curr)!) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  assert.equal(visited, 18, 'Cycle detected in SEED_CONCEPTS/SEED_EDGES');
  for (const p of SEED_PROBLEMS) {
    assert.ok(ids.has(p.conceptId), `Problem ${p.id} references unknown concept ${p.conceptId}`);
  }
});

test('clampMastery and computeBktTrace reject non-finite NaN mastery instead of propagating NaN', () => {
  assert.throws(() => clampMastery(Number.NaN));
  assert.throws(() =>
    computeBktTrace({
      conceptId: 'alg_linear_eq',
      conceptTitle: 'Linear',
      params: { pL0: 0.45, pT: 0.28, pG: 0.2, pS: 0.12 },
      priorMastery: Number.NaN,
      isCorrect: true,
      hintLevel: 1,
      prerequisiteIds: [],
      masteryByConcept: {},
    }),
  );
});

test('HttpSocraticAgentClient sends customProblemPrompt to /problem/analyze and preserves result.agentPipelineTrace from SSE done', async t => {
  let seenAnalyzeBody: Record<string, unknown> | null = null;
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
      if (req.url === '/internal/v1/socratic/problem/analyze') {
        seenAnalyzeBody = body;
        if (typeof body.customProblemPrompt !== 'string') {
          res.writeHead(422, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ detail: [{ loc: ['body', 'customProblemPrompt'], msg: 'Field required' }] }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            conceptId: 'alg_linear_eq',
            conceptTitleVi: 'Phương trình bậc nhất',
            conceptTitleEn: 'Linear Equations',
            difficulty: 'foundational',
            titleVi: 'Custom',
            titleEn: 'Custom',
            promptVi: body.customProblemPrompt,
            promptEn: body.customProblemPrompt,
            canonicalAnswer: '4',
            solutionSteps: ['2x = 8', 'x = 4'],
            isSymbolic: true,
          }),
        );
        return;
      }
      if (req.url === '/internal/v1/socratic/turn/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write('event: stage\ndata: {"type":"stage","stage":"misconception_detector","status":"completed","label":"M"}\n\n');
        res.write('event: token\ndata: {"type":"token","delta":"Try isolating x."}\n\n');
        res.write(
          'event: metadata\ndata: {"type":"metadata","hintLevel":2,"misconceptionCode":null,"misconceptionTitle":null,"bktTrace":null,"guardrailAudit":{"status":"pass","injectionDetected":false,"injectionPatterns":[],"leakDetected":false,"leakReasons":[],"rewriteAttempts":0,"earnedConfirmation":false,"sympyChecked":false},"detourSuggestedConceptId":null,"isSolved":false}\n\n',
        );
        res.write(
          'event: done\ndata: {"type":"done","result":{"tutorMessage":"Try isolating x.","hintLevel":2,"misconceptionCode":null,"misconceptionTitle":null,"bktTrace":null,"guardrailAudit":{"status":"pass","injectionDetected":false,"injectionPatterns":[],"leakDetected":false,"leakReasons":[],"rewriteAttempts":0,"earnedConfirmation":false,"sympyChecked":false},"agentPipelineTrace":[{"agent":"misconception_detector","summary":"checked","durationMs":1.5}],"detourSuggestedConceptId":null,"isSolved":false,"activeMastery":{}}}\n\n',
        );
        res.end();
      }
    });
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));

  const addr = server.address() as { port: number };
  const client = new HttpSocraticAgentClient(
    readApiConfig({ API_AGENT_SERVICE_URL: `http://127.0.0.1:${addr.port}` }),
  );

  // BUG-1 regression: must send `customProblemPrompt` so FastAPI returns 200 with canonicalAnswer='4'
  const analyzed = await client.analyzeProblem('Solve 2x + 6 = 14', 'en');
  assert.ok(seenAnalyzeBody !== null && 'customProblemPrompt' in seenAnalyzeBody, 'Expected customProblemPrompt key in analyze payload');
  assert.equal(analyzed.canonicalAnswer, '4');

  // BUG-2 regression: must extract `parsed.result.agentPipelineTrace` from Python's done payload
  const streamed = await client.streamTurn(
    {
      sessionId: 's1',
      problemId: 'p1',
      conceptId: 'alg_linear_eq',
      conceptTitle: 'Linear Equations',
      problemPrompt: 'Solve 2x + 6 = 14',
      canonicalAnswer: '4',
      solutionSteps: ['x = 4'],
      studentMessage: 'x = 2',
      language: 'en',
      currentHintLevel: 1,
      turnCount: 0,
      activeMastery: {},
      history: [],
    },
    () => {},
  );
  assert.equal(streamed.agentPipelineTrace.length, 1);
  assert.equal(streamed.agentPipelineTrace[0]?.agent, 'misconception_detector');
});

test('all /instructor/* routes return 403 for student role and custom/detour/privacy endpoints enforce Zero-Leak', async t => {
  const identityStore = new MemoryIdentityAndProvisioning();
  const socraticRepo = new MemorySocraticRepository();
  const SECRET_ANS = 'CHALLENGER_SECRET_4242';
  const SECRET_STEP = 'CHALLENGER_SECRET_STEP_9999';
  socraticRepo.problems[0] = {
    ...socraticRepo.problems[0]!,
    canonicalAnswer: SECRET_ANS,
    solutionSteps: [SECRET_STEP],
  };

  const config = readApiConfig({ API_WEB_ORIGIN: origin });
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY)
    .useValue(identityStore)
    .overrideProvider(ACCOUNT_PROVISIONING)
    .useValue(identityStore)
    .overrideProvider(SOCRATIC_REPOSITORY)
    .useValue(socraticRepo)
    .overrideProvider(PostgresUnitOfWork)
    .useValue(new MemoryUnitOfWork())
    .compile();

  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());

  const server = app.getHttpServer();
  const studentAgent = request.agent(server);
  const anon = await studentAgent.get('/api/v1/auth/session').expect(200);
  const loginRes = await studentAgent
    .post('/api/v1/auth/demo-login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ role: 'student' })
    .expect(200);
  const csrf = loginRes.body.csrfToken as string;

  const sessionRes = await studentAgent
    .post('/api/v1/socratic/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ problemId: socraticRepo.problems[0]!.id, language: 'en' })
    .expect(201);
  const sessionId = sessionRes.body.id as string;

  // Exhaustive student RBAC 403 checks across every /instructor/* route
  await studentAgent.get('/api/v1/socratic/instructor/overview').expect(403);
  await studentAgent.get('/api/v1/socratic/instructor/problems').expect(403);
  await studentAgent
    .post('/api/v1/socratic/instructor/problems')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({
      conceptId: 'alg_linear_eq',
      difficulty: 'foundational',
      titleVi: 'Test Title Vi',
      titleEn: 'Test Title En',
      promptVi: 'Solve x=1',
      promptEn: 'Solve x=1',
      canonicalAnswer: '1',
      solutionSteps: ['x=1'],
    })
    .expect(403);
  await studentAgent
    .patch(`/api/v1/socratic/instructor/problems/${socraticRepo.problems[0]!.id}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ canonicalAnswer: '0' })
    .expect(403);
  await studentAgent
    .delete(`/api/v1/socratic/instructor/problems/${socraticRepo.problems[0]!.id}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .expect(403);
  await studentAgent.get(`/api/v1/socratic/instructor/sessions/${sessionId}`).expect(403);
  await studentAgent
    .post(`/api/v1/socratic/instructor/sessions/${sessionId}/notes`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ note: 'Unauthorized note' })
    .expect(403);

  // Custom problem + detour + privacy export source (listSessionsForAccount) must uphold Zero-Leak
  const customRes = await studentAgent
    .post('/api/v1/socratic/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ customProblemPrompt: 'Solve the equation 2x + 6 = 14 for x.', language: 'en' })
    .expect(201);
  const customRaw = JSON.stringify(customRes.body);
  assert.ok(!customRaw.includes('canonicalAnswer'));
  assert.ok(!customRaw.includes('solutionSteps'));

  const detourRes = await studentAgent
    .post(`/api/v1/socratic/sessions/${sessionId}/detour`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ targetConceptId: 'alg_linear_eq' })
    .expect(201);
  const detourRaw = JSON.stringify(detourRes.body);
  assert.ok(!detourRaw.includes('canonicalAnswer'));
  assert.ok(!detourRaw.includes('solutionSteps'));
  assert.ok(!detourRaw.includes(SECRET_ANS));
  assert.ok(!detourRaw.includes(SECRET_STEP));

  const socraticSvc = module.get(SocraticService);
  const exportedSessions = await socraticSvc.listSessionsForAccount(loginRes.body.account.id);
  const exportRaw = JSON.stringify(exportedSessions);
  assert.ok(!exportRaw.includes('canonicalAnswer'));
  assert.ok(!exportRaw.includes('solutionSteps'));
  assert.ok(!exportRaw.includes(SECRET_ANS));
  assert.ok(!exportRaw.includes(SECRET_STEP));
});
