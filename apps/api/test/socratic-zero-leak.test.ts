import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { studentPuzzleViewSchema } from '@pyneath/contracts';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { ACCOUNT_PROVISIONING } from '../src/modules/identity/public-api';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/identity.ports';
import { SOCRATIC_REPOSITORY } from '../src/modules/socratic/application/socratic.ports';
import {
  sanitizeBoardAnnotations,
  stripDebugTags,
  toCoachPuzzleView,
  toStudentPuzzleView,
} from '../src/modules/socratic/domain/socratic.types';
import {
  MemoryIdentityAndProvisioning,
  MemorySocraticRepository,
  MemoryUnitOfWork,
} from './helpers/socratic-fixtures';

const origin = 'http://127.0.0.1:5173';
const SECRET_MOVE = 'e1e4';
const SECRET_SAN = 'SECRET_SAN_Rxe4_99182';
const SECRET_MOTIF = 'SECRET_TACTICAL_MOTIF_DO_NOT_LEAK_7741';

test('toStudentPuzzleView strictly strips solutionMovesUci, solutionSan, and tacticalMotifNotes', () => {
  const repo = new MemorySocraticRepository();
  const base = repo.puzzles[0]!;
  const sensitive = {
    ...base,
    solutionMovesUci: [SECRET_MOVE],
    solutionSan: [SECRET_SAN],
    tacticalMotifNotes: SECRET_MOTIF,
  };

  const studentView = toStudentPuzzleView(sensitive, repo.skills[0], ['chess_hanging_piece']);
  const parsed = studentPuzzleViewSchema.parse(studentView);
  assert.equal('solutionMovesUci' in parsed, false);
  assert.equal('solutionSan' in parsed, false);
  assert.equal('tacticalMotifNotes' in parsed, false);
  assert.ok(!JSON.stringify(parsed).includes(SECRET_SAN));
  assert.ok(!JSON.stringify(parsed).includes(SECRET_MOTIF));

  const coachView = toCoachPuzzleView(sensitive, repo.skills[0], ['chess_hanging_piece']);
  assert.deepEqual(coachView.solutionMovesUci, [SECRET_MOVE]);
  assert.deepEqual(coachView.solutionSan, [SECRET_SAN]);
  assert.equal(coachView.tacticalMotifNotes, SECRET_MOTIF);
});

test('sanitizeBoardAnnotations strips best-move arrows and restricts candidatePieceSquare to hint >= 3', () => {
  const fen = 'r1bq1rk1/ppp2ppp/2np4/8/2B1b3/5N2/PPPP1PPP/RNBQR1K1 w - - 0 8';
  const raw = {
    warningSquares: ['e4'],
    highlightZones: ['e1'],
    attackArrows: [
      { from: 'e1', to: 'e4', tone: 'focus' as const },
      { from: 'c6', to: 'e5', tone: 'danger' as const },
    ],
    candidatePieceSquare: 'e1',
    refutationMoveUci: null,
    refutationSan: null,
  };

  const l2 = sanitizeBoardAnnotations(raw, ['e1e4'], 2, fen)!;
  assert.equal(l2.attackArrows.length, 1);
  assert.equal(l2.attackArrows[0]!.from, 'c6');
  assert.equal(l2.candidatePieceSquare, null);

  const l3 = sanitizeBoardAnnotations(raw, ['e1e4'], 3, fen)!;
  assert.equal(l3.attackArrows.length, 1);
  assert.equal(l3.candidatePieceSquare, 'e1');

  assert.equal(
    stripDebugTags('[L2] CHESS-01 BKT ZPD Guardrail VIN-02 Hãy kiểm tra ô e4.'),
    'Hãy kiểm tra ô e4.',
  );
});

test('all student HTTP & SSE endpoints enforce Zero-Leak and Zero-Jargon while coach endpoints retain full data', async t => {
  const identityStore = new MemoryIdentityAndProvisioning();
  const socraticRepo = new MemorySocraticRepository();
  socraticRepo.puzzles[0] = {
    ...socraticRepo.puzzles[0]!,
    solutionSan: [SECRET_SAN],
    tacticalMotifNotes: SECRET_MOTIF,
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
    assert.ok(!raw.includes('solutionMovesUci'), `${label} leaked solutionMovesUci key`);
    assert.ok(!raw.includes('solutionSan'), `${label} leaked solutionSan key`);
    assert.ok(!raw.includes('tacticalMotifNotes'), `${label} leaked tacticalMotifNotes key`);
    assert.ok(!raw.includes(SECRET_SAN), `${label} leaked solutionSan value`);
    assert.ok(!raw.includes(SECRET_MOTIF), `${label} leaked tacticalMotifNotes value`);
  };

  const puzzlesRes = await studentAgent.get('/api/v1/chess/puzzles').expect(200);
  assertZeroLeak(puzzlesRes.body, 'GET /puzzles');
  for (const p of puzzlesRes.body.puzzles) {
    studentPuzzleViewSchema.parse(p);
  }

  const sessionRes = await studentAgent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ mode: 'puzzle', puzzleId: socraticRepo.puzzles[0]!.id, language: 'vi' })
    .expect(201);
  assertZeroLeak(sessionRes.body, 'POST /sessions');
  const sessionId = sessionRes.body.id as string;

  const getSessionRes = await studentAgent.get(`/api/v1/chess/sessions/${sessionId}`).expect(200);
  assertZeroLeak(getSessionRes.body, 'GET /sessions/:id');

  const listSessionsRes = await studentAgent.get('/api/v1/chess/sessions').expect(200);
  assertZeroLeak(listSessionsRes.body, 'GET /sessions');

  // Wrong move triggers blunder coaching without leaking solution
  const moveRes = await studentAgent
    .post(`/api/v1/chess/sessions/${sessionId}/move`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ from: 'f3', to: 'g5' })
    .expect(200);
  assertZeroLeak(moveRes.body, 'POST /move');
  assert.equal(moveRes.body.turn.isSolved, false);
  assert.equal(moveRes.body.turn.misconceptionCode, null);
  assert.equal(moveRes.body.turn.bktTrace, null);
  assert.equal(moveRes.body.turn.guardrailAudit, null);
  assert.ok(!/\[L[1-4]\]|CHESS-\d{2}|\bBKT\b|\bZPD\b|Guardrail|VIN-02/.test(moveRes.body.turn.content));

  const streamRes = await studentAgent
    .post(`/api/v1/chess/sessions/${sessionId}/chat/stream`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ message: 'Cho em gợi ý bước tiếp theo với ạ' })
    .expect(200);
  assertZeroLeak(streamRes.text, 'POST /chat/stream SSE');

  const detourRes = await studentAgent
    .post(`/api/v1/chess/sessions/${sessionId}/detour`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', studentCsrf)
    .send({ targetSkillId: 'chess_hanging_piece' })
    .expect(201);
  assertZeroLeak(detourRes.body, 'POST /detour');

  // Student cannot access coach endpoints
  await studentAgent.get('/api/v1/chess/coach/puzzles').expect(403);
  await studentAgent.get(`/api/v1/chess/coach/sessions/${sessionId}`).expect(403);

  // Coach CAN view solutionMovesUci, solutionSan & tacticalMotifNotes
  const coachAgent = request.agent(server);
  const coachAnon = await coachAgent.get('/api/v1/auth/session').expect(200);
  await coachAgent
    .post('/api/v1/auth/demo-login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', coachAnon.body.csrfToken)
    .send({ role: 'instructor' })
    .expect(200);

  const coachPuzzles = await coachAgent.get('/api/v1/chess/coach/puzzles').expect(200);
  const target = coachPuzzles.body.puzzles.find((p: { id: string }) => p.id === socraticRepo.puzzles[0]!.id);
  assert.deepEqual(target.solutionMovesUci, [SECRET_MOVE]);
  assert.deepEqual(target.solutionSan, [SECRET_SAN]);
  assert.equal(target.tacticalMotifNotes, SECRET_MOTIF);
});
