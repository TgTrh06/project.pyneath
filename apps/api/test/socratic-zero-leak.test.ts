import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { studentProblemViewSchema } from '@pyneath/contracts';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { ACCOUNT_PROVISIONING } from '../src/modules/identity/public-api';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/identity.ports';
import { SOCRATIC_REPOSITORY } from '../src/modules/socratic/application/socratic.ports';
import { toInstructorProblemView, toStudentProblemView } from '../src/modules/socratic/domain/socratic.types';
import {
  MemoryIdentityAndProvisioning,
  MemorySocraticRepository,
  MemoryUnitOfWork,
} from './helpers/socratic-fixtures';

const origin = 'http://127.0.0.1:5173';
const SECRET_ANSWER = 'SECRET_CANONICAL_ANSWER_99182';
const SECRET_STEP = 'SECRET_SOLUTION_STEP_DO_NOT_LEAK_7741';

test('toStudentProblemView strictly strips canonicalAnswer and solutionSteps', () => {
  const repo = new MemorySocraticRepository();
  const base = repo.problems[0]!;
  const sensitive = {
    ...base,
    canonicalAnswer: SECRET_ANSWER,
    solutionSteps: [SECRET_STEP],
  };

  const studentView = toStudentProblemView(sensitive, repo.concepts[0], ['alg_linear_eq']);
  const parsed = studentProblemViewSchema.parse(studentView);
  assert.equal('canonicalAnswer' in parsed, false);
  assert.equal('solutionSteps' in parsed, false);
  assert.ok(!JSON.stringify(parsed).includes(SECRET_ANSWER));
  assert.ok(!JSON.stringify(parsed).includes(SECRET_STEP));

  const instructorView = toInstructorProblemView(sensitive, repo.concepts[0], ['alg_linear_eq']);
  assert.equal(instructorView.canonicalAnswer, SECRET_ANSWER);
  assert.deepEqual(instructorView.solutionSteps, [SECRET_STEP]);
});

test('all student HTTP & SSE endpoints enforce Zero-Leak while instructor endpoints retain solution data', async t => {
  const identityStore = new MemoryIdentityAndProvisioning();
  const socraticRepo = new MemorySocraticRepository();
  socraticRepo.problems[0] = {
    ...socraticRepo.problems[0]!,
    canonicalAnswer: SECRET_ANSWER,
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
  const studentCsrf = loginRes.body.csrfToken as string;

  const assertZeroLeak = (payload: unknown, label: string) => {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    assert.ok(!raw.includes('canonicalAnswer'), `${label} leaked canonicalAnswer key`);
    assert.ok(!raw.includes('solutionSteps'), `${label} leaked solutionSteps key`);
    assert.ok(!raw.includes(SECRET_ANSWER), `${label} leaked canonicalAnswer value`);
    assert.ok(!raw.includes(SECRET_STEP), `${label} leaked solutionSteps value`);
  };

  const problemsRes = await studentAgent.get('/api/v1/socratic/problems').expect(200);
  assertZeroLeak(problemsRes.body, 'GET /problems');
  for (const p of problemsRes.body.problems) {
    studentProblemViewSchema.parse(p);
  }

  const sessionRes = await studentAgent
    .post('/api/v1/socratic/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ problemId: socraticRepo.problems[0]!.id, language: 'vi' })
    .expect(201);
  assertZeroLeak(sessionRes.body, 'POST /sessions');
  const sessionId = sessionRes.body.id as string;

  const getSessionRes = await studentAgent.get(`/api/v1/socratic/sessions/${sessionId}`).expect(200);
  assertZeroLeak(getSessionRes.body, 'GET /sessions/:id');

  const listSessionsRes = await studentAgent.get('/api/v1/socratic/sessions').expect(200);
  assertZeroLeak(listSessionsRes.body, 'GET /sessions');

  const turnRes = await studentAgent
    .post(`/api/v1/socratic/sessions/${sessionId}/turns`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ message: 'Em chuyển vế được x = 2?' })
    .expect(200);
  assertZeroLeak(turnRes.body, 'POST /turns');
  assert.equal(turnRes.body.turn.isSolved, false);

  const streamRes = await studentAgent
    .post(`/api/v1/socratic/sessions/${sessionId}/turns/stream`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ message: 'Cho em gợi ý bước tiếp theo với ạ' })
    .expect(200);
  assertZeroLeak(streamRes.text, 'POST /turns/stream SSE');

  const detourRes = await studentAgent
    .post(`/api/v1/socratic/sessions/${sessionId}/detour`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ targetConceptId: 'alg_linear_eq' })
    .expect(201);
  assertZeroLeak(detourRes.body, 'POST /detour');

  // Student cannot access instructor endpoints
  await studentAgent.get('/api/v1/socratic/instructor/problems').expect(403);
  await studentAgent.get(`/api/v1/socratic/instructor/sessions/${sessionId}`).expect(403);

  // Instructor CAN view canonicalAnswer & solutionSteps
  const instructorAgent = request.agent(server);
  const instrAnon = await instructorAgent.get('/api/v1/auth/session').expect(200);
  await instructorAgent
    .post('/api/v1/auth/demo-login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instrAnon.body.csrfToken)
    .send({ role: 'instructor' })
    .expect(200);

  const instrProblems = await instructorAgent.get('/api/v1/socratic/instructor/problems').expect(200);
  const target = instrProblems.body.problems.find((p: { id: string }) => p.id === socraticRepo.problems[0]!.id);
  assert.equal(target.canonicalAnswer, SECRET_ANSWER);
  assert.deepEqual(target.solutionSteps, [SECRET_STEP]);
});
