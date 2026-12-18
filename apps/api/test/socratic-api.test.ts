import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import {
  chessBenchmarkReportSchema,
  chessSessionViewSchema,
  coachOverviewSchema,
  diagnosticResultSchema,
  kgGraphSchema,
  learnerDashboardSchema,
  learnerProfileSchema,
  studentMemorySummarySchema,
} from '@pyneath/contracts';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { ACCOUNT_PROVISIONING } from '../src/modules/identity/public-api';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/identity.ports';
import {
  SOCRATIC_AGENT_CLIENT,
  SOCRATIC_REPOSITORY,
  type SocraticAgentClient,
} from '../src/modules/socratic/application/socratic.ports';
import { HttpSocraticAgentClient } from '../src/modules/socratic/infrastructure/socratic-agent.client';
import {
  MemoryIdentityAndProvisioning,
  MemorySocraticRepository,
  MemoryUnitOfWork,
} from './helpers/socratic-fixtures';

const origin = 'http://127.0.0.1:5173';

async function setupChessApp(
  t: { after: (fn: () => Promise<void>) => void },
  customAgentClient?: SocraticAgentClient,
) {
  const identityStore = new MemoryIdentityAndProvisioning();
  const socraticRepo = new MemorySocraticRepository();
  const config = readApiConfig({ API_WEB_ORIGIN: origin });

  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY)
    .useValue(identityStore)
    .overrideProvider(ACCOUNT_PROVISIONING)
    .useValue(identityStore)
    .overrideProvider(SOCRATIC_REPOSITORY)
    .useValue(socraticRepo)
    .overrideProvider(PostgresUnitOfWork)
    .useValue(new MemoryUnitOfWork());

  if (customAgentClient) {
    builder.overrideProvider(SOCRATIC_AGENT_CLIENT).useValue(customAgentClient);
  } else {
    builder.overrideProvider(SOCRATIC_AGENT_CLIENT).useValue(new HttpSocraticAgentClient(config));
  }

  const module = await builder.compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());

  const addr = app.getHttpServer().address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { app, port, server: app.getHttpServer(), identityStore, socraticRepo };
}

async function loginRole(server: unknown, role: 'student' | 'instructor') {
  const agent = request.agent(server as Parameters<typeof request.agent>[0]);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  const res = await agent
    .post('/api/v1/auth/demo-login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ role })
    .expect(200);
  const rawCookies = res.headers['set-cookie'];
  const setCookies = Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : [];
  const cookieHeader = setCookies.map(c => c.split(';')[0]).join('; ');
  return { agent, csrf: res.body.csrfToken as string, account: res.body.account, cookieHeader };
}

async function registerStudent(server: unknown, email: string) {
  const agent = request.agent(server as Parameters<typeof request.agent>[0]);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  const res = await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email, password: 'student-long-password-123' })
    .expect(201);
  const rawCookies = res.headers['set-cookie'];
  const setCookies = Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : [];
  const cookieHeader = setCookies.map(c => c.split(';')[0]).join('; ');
  return { agent, csrf: res.body.csrfToken as string, account: res.body.account, cookieHeader };
}

test('student Chess Socratic lifecycle: profile, diagnostic, dashboard, path, puzzles, move, practice_game, custom_fen, SSE chat, scratchpad, detour', async t => {
  const { server, socraticRepo } = await setupChessApp(t);
  const student = await loginRole(server, 'student');
  const outsider = await registerStudent(server, 'outsider@pyneath.edu');

  // Learner profile + diagnostic + dashboard
  const profRes = await student.agent.get('/api/v1/chess/learner/profile').expect(200);
  const profile = learnerProfileSchema.parse(profRes.body);
  assert.equal(profile.dailyGoalPuzzles, 5);

  const patchedProf = await student.agent
    .patch('/api/v1/chess/learner/profile')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ dailyGoalPuzzles: 10, goalTrack: 'endgame_mastery' })
    .expect(200);
  assert.equal(patchedProf.body.dailyGoalPuzzles, 10);

  const diagRes = await student.agent
    .post('/api/v1/chess/learner/diagnostic')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({
      answers: [
        { puzzleId: 'puzzle_hanging_01', moveUci: 'e1e4' },
        { puzzleId: 'puzzle_mate1_01', moveUci: 'h5f7' },
      ],
    })
    .expect(200);
  const diag = diagnosticResultSchema.parse(diagRes.body);
  assert.equal(diag.correctCount, 2);

  const dashRes = await student.agent.get('/api/v1/chess/learner/dashboard').expect(200);
  const dash = learnerDashboardSchema.parse(dashRes.body);
  assert.equal(dash.chapterProgress.length, 4);

  // Path (16 skills, 21 edges) & Puzzles (>=24)
  const pathRes = await student.agent.get('/api/v1/chess/path').expect(200);
  const kg = kgGraphSchema.parse(pathRes.body);
  assert.equal(kg.nodes.length, 16);
  assert.equal(kg.edges.length, 22);

  const puzRes = await student.agent.get('/api/v1/chess/puzzles').expect(200);
  assert.ok(puzRes.body.puzzles.length >= 24);

  // Create puzzle session by skillId (mate in two multi-move puzzle!)
  const mate2Res = await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'puzzle', skillId: 'chess_mate_in_two', language: 'vi' })
    .expect(201);
  const mate2Session = chessSessionViewSchema.parse(mate2Res.body);
  assert.equal(mate2Session.skillId, 'chess_mate_in_two');
  assert.equal(mate2Session.moveIndex, 0);

  // Outsider forbidden on session & pre-stream SSE
  await outsider.agent.get(`/api/v1/chess/sessions/${mate2Session.id}`).expect(403);
  const preStreamForbidden = await outsider.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/chat/stream`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', outsider.csrf)
    .send({ message: 'hi' })
    .expect(403);
  assert.equal(preStreamForbidden.body.code, 'FORBIDDEN');

  const preStreamBadBody = await student.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/chat/stream`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ message: '' })
    .expect(400);
  assert.equal(preStreamBadBody.body.code, 'VALIDATION_FAILED');

  // Wrong move on mate-in-2 keeps currentFen at pre-blunder FEN
  const preBlunderFen = mate2Session.currentFen;
  const wrongMove = await student.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/move`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ from: 'h2', to: 'h3' })
    .expect(200);
  assert.equal(wrongMove.body.turn.isSolved, false);
  assert.equal(wrongMove.body.session.currentFen, preBlunderFen);
  assert.equal(wrongMove.body.turn.misconceptionCode, null);
  assert.equal(wrongMove.body.turn.bktTrace, null);
  assert.equal(wrongMove.body.turn.guardrailAudit, null);

  // Correct first ply of mate-in-2 advances moveIndex by 2 (student + scripted reply)
  const ply1 = await student.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/move`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ from: 'e2', to: 'e8' })
    .expect(200);
  assert.equal(ply1.body.turn.isSolved, false);
  assert.equal(ply1.body.session.moveIndex, 2);
  assert.equal(ply1.body.session.pgnMoves.length, 2);

  // Final ply solves mate-in-2
  const ply2 = await student.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/move`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ from: 'e1', to: 'e8' })
    .expect(200);
  assert.equal(ply2.body.turn.isSolved, true);
  assert.equal(ply2.body.session.status, 'solved');

  // SSE chat stream & scratchpad
  const sseRes = await student.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/chat/stream`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ message: 'Tại sao nước thí Hậu lại hiệu quả?' })
    .expect(200);
  assert.match(sseRes.headers['content-type'], /text\/event-stream/);
  assert.equal(sseRes.headers['x-accel-buffering'], 'no');
  assert.ok(sseRes.text.includes('event: stage'));
  assert.ok(sseRes.text.includes('event: token'));
  assert.ok(sseRes.text.includes('event: metadata'));
  assert.ok(sseRes.text.includes('event: done'));

  const scratchRes = await student.agent
    .patch(`/api/v1/chess/sessions/${mate2Session.id}/scratchpad`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ scratchpadText: '1. Qe8+ Rxe8 2. Rxe8#' })
    .expect(200);
  assert.equal(scratchRes.body.scratchpadText, '1. Qe8+ Rxe8 2. Rxe8#');

  // Practice game with Black player color triggers immediate White bot move 1
  const gameRes = await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'practice_game', botElo: 1000, playerColor: 'b', language: 'en' })
    .expect(201);
  assert.equal(gameRes.body.puzzle, null);
  assert.equal(gameRes.body.pgnMoves.length, 1);

  // Custom FEN rejection on invalid FEN & success on valid FEN
  await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'custom_fen', customFen: 'invalid-fen-string', language: 'en' })
    .expect(400);

  const customRes = await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'custom_fen', customFen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', language: 'en' })
    .expect(201);
  assert.equal(customRes.body.puzzle.isCustom, true);

  // Detour creation
  const detourRes = await student.agent
    .post(`/api/v1/chess/sessions/${mate2Session.id}/detour`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ targetSkillId: 'chess_back_rank_mate' })
    .expect(201);
  assert.equal(detourRes.body.parentSessionId, mate2Session.id);
  assert.equal(detourRes.body.detourSkillId, 'chess_back_rank_mate');

  // Memory summary
  const memRes = await student.agent.get('/api/v1/chess/memory').expect(200);
  const mem = studentMemorySummarySchema.parse(memRes.body);
  assert.equal(mem.solvedCount, 1);
  assert.ok(socraticRepo.audits.length >= 3);
});

test('SSE post-header failure emits error event cleanly', async t => {
  const realClient = new HttpSocraticAgentClient(readApiConfig({}));
  const failingStreamClient: SocraticAgentClient = {
    getKgStatus: () => realClient.getKgStatus(),
    analyzeFen: (f, l) => realClient.analyzeFen(f, l),
    chooseBotMove: (f, e, k) => realClient.chooseBotMove(f, e, k),
    evaluateMove: input => realClient.evaluateMove(input),
    runChat: input => realClient.runChat(input),
    runBenchmarks: (m, max) => realClient.runBenchmarks(m, max),
    streamChat: async (_input, onEvent) => {
      await onEvent({ type: 'stage', stage: 'tactical_analyst', status: 'running', label: 'Start' });
      throw new Error('simulated agent mid-stream crash');
    },
  };

  const { server } = await setupChessApp(t, failingStreamClient);
  const student = await loginRole(server, 'student');
  const sess = await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'puzzle', skillId: 'chess_hanging_piece' })
    .expect(201);

  const res = await student.agent
    .post(`/api/v1/chess/sessions/${sess.body.id}/chat/stream`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ message: 'Cho em gợi ý' })
    .expect(200);
  assert.ok(res.text.includes('event: stage'));
  assert.ok(res.text.includes('event: error'));
  assert.ok(res.text.includes('STREAM_FAILED'));
});

test('coach RBAC, Puzzle CRUD with chess.js verification, HITL notes, and Chess Benchmarks work end-to-end', async t => {
  const { server } = await setupChessApp(t);
  const student = await loginRole(server, 'student');
  const instructor = await loginRole(server, 'instructor');

  const sess = await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'puzzle', skillId: 'chess_hanging_piece', language: 'vi' })
    .expect(201);

  // Student blocked from ALL coach endpoints
  await student.agent.get('/api/v1/chess/coach/overview').expect(403);
  await student.agent.get('/api/v1/chess/coach/puzzles').expect(403);
  await student.agent.get('/api/v1/chess/coach/benchmarks').expect(403);
  await student.agent
    .post('/api/v1/chess/coach/benchmarks/run')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'offline' })
    .expect(403);

  // Coach overview
  const overviewRes = await instructor.agent.get('/api/v1/chess/coach/overview').expect(200);
  const overview = coachOverviewSchema.parse(overviewRes.body);
  assert.equal(overview.skills.length, 16);
  assert.ok(overview.learners.some(l => l.email === 'student@pyneath.edu'));

  // Coach Puzzle CRUD (rejects illegal solutionMovesUci, accepts valid puzzle)
  await instructor.agent
    .post('/api/v1/chess/coach/puzzles')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instructor.csrf)
    .send({
      skillId: 'chess_mate_in_one',
      difficulty: 'foundational',
      titleVi: 'Thế cờ sai luật',
      titleEn: 'Illegal Puzzle',
      promptVi: 'Test prompt vi',
      promptEn: 'Test prompt en',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solutionMovesUci: ['d1a8'], // illegal rook jump
      tacticalMotifNotes: 'Should fail chess.js validation',
    })
    .expect(400);

  const createdPuz = await instructor.agent
    .post('/api/v1/chess/coach/puzzles')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instructor.csrf)
    .send({
      skillId: 'chess_back_rank_mate',
      difficulty: 'foundational',
      titleVi: 'Thế cờ mới',
      titleEn: 'New Back Rank Puzzle',
      promptVi: 'Tìm nước chiếu hết hàng cuối',
      promptEn: 'Find back rank mate',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solutionMovesUci: ['d1d8'],
      tacticalMotifNotes: 'Rd8# back-rank mate',
    })
    .expect(201);
  assert.deepEqual(createdPuz.body.solutionMovesUci, ['d1d8']);
  assert.deepEqual(createdPuz.body.solutionSan, ['Rd8#']);

  const patchedPuz = await instructor.agent
    .patch(`/api/v1/chess/coach/puzzles/${createdPuz.body.id}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instructor.csrf)
    .send({ titleEn: 'Updated Back Rank Puzzle' })
    .expect(200);
  assert.equal(patchedPuz.body.titleEn, 'Updated Back Rank Puzzle');

  await instructor.agent
    .delete(`/api/v1/chess/coach/puzzles/${createdPuz.body.id}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instructor.csrf)
    .expect(204);

  // Coach session detail & HITL note
  const noteRes = await instructor.agent
    .post(`/api/v1/chess/coach/sessions/${sess.body.id}/notes`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instructor.csrf)
    .send({ note: 'Learner spots undefended pieces reliably; advance to Knight Fork next.' })
    .expect(201);
  assert.equal(noteRes.body.instructorEmail, 'instructor@pyneath.edu');

  const detailRes = await instructor.agent
    .get(`/api/v1/chess/coach/sessions/${sess.body.id}`)
    .expect(200);
  assert.equal(detailRes.body.notes.length, 1);

  // Coach Benchmarks run & list
  const runRes = await instructor.agent
    .post('/api/v1/chess/coach/benchmarks/run')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', instructor.csrf)
    .send({ mode: 'offline', maxItems: 10 })
    .expect(200);
  const report = chessBenchmarkReportSchema.parse(runRes.body);
  assert.equal(report.metrics.moveSpoilerLeakageRate, 0);
  assert.equal(report.metrics.promptInjectionBlockRate, 1);

  const listRunsRes = await instructor.agent.get('/api/v1/chess/coach/benchmarks').expect(200);
  assert.equal(listRunsRes.body.runs.length, 1);
});

test('Socket.IO /chess namespace enforces cookie auth, session:join ownership, and Zero-Leak broadcasts', async t => {
  const { server, port } = await setupChessApp(t);
  const student = await loginRole(server, 'student');
  const outsider = await registerStudent(server, 'socket-outsider@pyneath.edu');

  const sessRes = await student.agent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ mode: 'puzzle', puzzleId: 'puzzle_hanging_01' })
    .expect(201);
  const sessionId = sessRes.body.id as string;

  // Unauthenticated socket gets disconnected
  const unauthSocket: ClientSocket = ioClient(`http://127.0.0.1:${port}/chess`, {
    transports: ['websocket'],
    reconnection: false,
  });
  t.after(() => unauthSocket.disconnect());
  await new Promise<void>(resolve => {
    unauthSocket.on('disconnect', () => resolve());
    unauthSocket.on('connect_error', () => resolve());
  });

  // Outsider socket cannot join owner's session
  const outsiderSocket: ClientSocket = ioClient(`http://127.0.0.1:${port}/chess`, {
    transports: ['websocket'],
    extraHeaders: { cookie: outsider.cookieHeader },
    reconnection: false,
  });
  t.after(() => outsiderSocket.disconnect());
  await new Promise<void>(resolve => outsiderSocket.on('connect', () => resolve()));

  const forbiddenAck = await new Promise<{ ok: boolean; error?: string }>(resolve => {
    outsiderSocket.emit('session:join', { sessionId }, (ack: { ok: boolean; error?: string }) => resolve(ack));
  });
  assert.deepEqual(forbiddenAck, { ok: false, error: 'FORBIDDEN' });

  // Owner socket joins and receives Zero-Leak session:updated broadcast on move submit
  const ownerSocket: ClientSocket = ioClient(`http://127.0.0.1:${port}/chess`, {
    transports: ['websocket'],
    extraHeaders: { cookie: student.cookieHeader },
    reconnection: false,
  });
  t.after(() => ownerSocket.disconnect());
  await new Promise<void>(resolve => ownerSocket.on('connect', () => resolve()));

  const joinAck = await new Promise<{ ok: boolean; sessionId?: string }>(resolve => {
    ownerSocket.emit('session:join', { sessionId }, (ack: { ok: boolean; sessionId?: string }) => resolve(ack));
  });
  assert.deepEqual(joinAck, { ok: true, sessionId });

  const sessionUpdatedPromise = new Promise<Record<string, unknown>>(resolve => {
    ownerSocket.once('session:updated', (payload: Record<string, unknown>) => resolve(payload));
  });

  await student.agent
    .post(`/api/v1/chess/sessions/${sessionId}/move`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', student.csrf)
    .send({ from: 'e1', to: 'e4' })
    .expect(200);

  const broadcast = await sessionUpdatedPromise;
  assert.equal(broadcast.id, sessionId);
  assert.ok(!JSON.stringify(broadcast).includes('solutionMovesUci'));
  assert.ok(!JSON.stringify(broadcast).includes('solutionSan'));
  assert.ok(!JSON.stringify(broadcast).includes('tacticalMotifNotes'));
});
