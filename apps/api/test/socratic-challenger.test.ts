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
  SEED_EDGES,
  SEED_MISCONCEPTIONS,
  SEED_PUZZLES,
  SEED_SKILLS,
} from '../src/modules/socratic/infrastructure/socratic.catalog';
import {
  clampMastery,
  computeBktTrace,
  validatePuzzlePositionAndMoves,
} from '../src/modules/socratic/domain/socratic.types';
import {
  MemoryIdentityAndProvisioning,
  MemorySocraticRepository,
  MemoryUnitOfWork,
} from './helpers/socratic-fixtures';

const origin = 'http://127.0.0.1:5173';

test('chess catalog KG DAG has 16 skills, 22 edges, 0 cycles, valid BKT params, and 100% legal chess.js puzzles', () => {
  assert.equal(SEED_SKILLS.length, 16);
  assert.equal(SEED_EDGES.length, 22);
  assert.equal(SEED_MISCONCEPTIONS.length, 16);
  assert.ok(SEED_PUZZLES.length >= 24);

  const ids = new Set(SEED_SKILLS.map(s => s.id));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const s of SEED_SKILLS) {
    inDegree.set(s.id, 0);
    adj.set(s.id, []);
    assert.ok(s.bktParams.pG > 0 && s.bktParams.pG < 0.5);
    assert.ok(s.bktParams.pS > 0 && s.bktParams.pS < 0.5);
    assert.ok(s.bktParams.pG + s.bktParams.pS < 1);
  }
  for (const e of SEED_EDGES) {
    assert.ok(ids.has(e.fromSkillId));
    assert.ok(ids.has(e.toSkillId));
    adj.get(e.fromSkillId)!.push(e.toSkillId);
    inDegree.set(e.toSkillId, (inDegree.get(e.toSkillId) ?? 0) + 1);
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
  assert.equal(visited, 16, 'Cycle detected in SEED_SKILLS/SEED_EDGES');

  const coveredSkills = new Set<string>();
  for (const p of SEED_PUZZLES) {
    assert.ok(ids.has(p.skillId), `Puzzle ${p.id} references unknown skill ${p.skillId}`);
    const verified = validatePuzzlePositionAndMoves(p.fen, p.solutionMovesUci);
    assert.ok(verified !== null, `Puzzle ${p.id} failed chess.js legality verification`);
    assert.equal(verified.sideToMove, p.sideToMove, `Puzzle ${p.id} sideToMove mismatch`);
    coveredSkills.add(p.skillId);
  }
  assert.equal(coveredSkills.size, 16, 'All 16 chess skills must be covered by seeded puzzles');
});

test('clampMastery and computeBktTrace reject non-finite NaN mastery instead of propagating NaN', () => {
  assert.throws(() => clampMastery(Number.NaN));
  assert.throws(() =>
    computeBktTrace({
      skillId: 'chess_hanging_piece',
      skillTitle: 'Hanging Piece',
      params: { pL0: 0.42, pT: 0.28, pG: 0.18, pS: 0.12 },
      priorMastery: Number.NaN,
      isCorrect: true,
      hintLevel: 1,
      prerequisiteIds: [],
      masteryBySkill: {},
    }),
  );
});

test('HttpSocraticAgentClient calls /internal/v1/chess/fen/analyze and preserves agentPipelineTrace from SSE done', async t => {
  let seenAnalyzeBody: Record<string, unknown> | null = null;
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
      if (req.url === '/internal/v1/chess/fen/analyze') {
        seenAnalyzeBody = body;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            fen: body.customFen,
            sideToMove: 'w',
            evalCp: 900,
            bestMoveUci: 'd1d8',
            bestMoveSan: 'Rd8#',
            skillId: 'chess_back_rank_mate',
            difficulty: 'foundational',
            titleVi: 'Custom',
            titleEn: 'Custom',
            promptVi: 'Find mate',
            promptEn: 'Find mate',
            tacticalMotifNotes: 'Back rank mate',
            boardAnnotations: {
              warningSquares: [],
              highlightZones: [],
              attackArrows: [],
              candidatePieceSquare: null,
              refutationMoveUci: null,
              refutationSan: null,
            },
          }),
        );
        return;
      }
      if (req.url === '/internal/v1/chess/chat/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write('event: stage\ndata: {"type":"stage","stage":"tactical_analyst","status":"completed","label":"T"}\n\n');
        res.write('event: token\ndata: {"type":"token","delta":"Scan the 8th rank."}\n\n');
        res.write(
          'event: metadata\ndata: {"type":"metadata","hintLevel":2,"misconceptionTitle":null,"boardAnnotations":{"warningSquares":[],"highlightZones":[],"attackArrows":[],"candidatePieceSquare":null,"refutationMoveUci":null,"refutationSan":null},"moveQuality":null,"evalCp":0,"botReplyUci":null,"botReplySan":null,"detourSuggestedSkillId":null,"isSolved":false,"misconceptionCode":null,"bktTrace":null,"guardrailAudit":null}\n\n',
        );
        res.write(
          'event: done\ndata: {"type":"done","result":{"tutorMessage":"Scan the 8th rank.","hintLevel":2,"moveUci":null,"moveSan":null,"fenAfter":"6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1","evalCp":0,"moveQuality":null,"isPuzzleCorrect":false,"isSolved":false,"botReplyUci":null,"botReplySan":null,"misconceptionCode":null,"misconceptionTitle":null,"boardAnnotations":{"warningSquares":[],"highlightZones":[],"attackArrows":[],"candidatePieceSquare":null,"refutationMoveUci":null,"refutationSan":null},"bktTrace":null,"guardrailAudit":{"status":"pass","injectionDetected":false,"injectionPatterns":[],"leakDetected":false,"leakReasons":[],"rewriteAttempts":0,"earnedConfirmation":false,"chessRulesChecked":true},"agentPipelineTrace":[{"agent":"tactical_analyst","summary":"checked","durationMs":1.5}],"detourSuggestedSkillId":null,"activeMastery":{}}}\n\n',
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

  const analyzed = await client.analyzeFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'en');
  assert.ok(seenAnalyzeBody !== null && 'customFen' in seenAnalyzeBody);
  assert.equal(analyzed.bestMoveUci, 'd1d8');

  const streamed = await client.streamChat(
    {
      sessionId: 's1',
      mode: 'puzzle',
      skillId: 'chess_back_rank_mate',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solutionMovesUci: ['d1d8'],
      moveIndex: 0,
      studentMessage: 'Hint please',
      language: 'en',
      currentHintLevel: 1,
      turnCount: 0,
      activeMastery: {},
      history: [],
    },
    () => {},
  );
  assert.equal(streamed.agentPipelineTrace.length, 1);
  assert.equal(streamed.agentPipelineTrace[0]?.agent, 'tactical_analyst');
});

test('all /coach/* routes return 403 for student role and custom/detour/privacy endpoints enforce Zero-Leak', async t => {
  const identityStore = new MemoryIdentityAndProvisioning();
  const socraticRepo = new MemorySocraticRepository();
  const SECRET_SAN = 'CHALLENGER_SECRET_SAN_4242';
  const SECRET_MOTIF = 'CHALLENGER_SECRET_MOTIF_9999';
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
  const csrf = loginRes.body.csrfToken as string;

  const sessionRes = await studentAgent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ mode: 'puzzle', puzzleId: socraticRepo.puzzles[0]!.id, language: 'en' })
    .expect(201);
  const sessionId = sessionRes.body.id as string;

  // Exhaustive student RBAC 403 checks across every /coach/* route
  await studentAgent.get('/api/v1/chess/coach/overview').expect(403);
  await studentAgent.get('/api/v1/chess/coach/puzzles').expect(403);
  await studentAgent
    .post('/api/v1/chess/coach/puzzles')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({
      skillId: 'chess_back_rank_mate',
      difficulty: 'foundational',
      titleVi: 'Test Title Vi',
      titleEn: 'Test Title En',
      promptVi: 'Find mate',
      promptEn: 'Find mate',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solutionMovesUci: ['d1d8'],
      tacticalMotifNotes: 'Rd8#',
    })
    .expect(403);
  await studentAgent
    .patch(`/api/v1/chess/coach/puzzles/${socraticRepo.puzzles[0]!.id}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ titleEn: 'Unauthorized' })
    .expect(403);
  await studentAgent
    .delete(`/api/v1/chess/coach/puzzles/${socraticRepo.puzzles[0]!.id}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .expect(403);
  await studentAgent.get(`/api/v1/chess/coach/sessions/${sessionId}`).expect(403);
  await studentAgent
    .post(`/api/v1/chess/coach/sessions/${sessionId}/notes`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ note: 'Unauthorized note' })
    .expect(403);
  await studentAgent.get('/api/v1/chess/coach/benchmarks').expect(403);
  await studentAgent
    .post('/api/v1/chess/coach/benchmarks/run')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ mode: 'offline' })
    .expect(403);

  // Custom FEN + detour + privacy export source (listSessionsForAccount) must uphold Zero-Leak
  const customRes = await studentAgent
    .post('/api/v1/chess/sessions')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ mode: 'custom_fen', customFen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', language: 'en' })
    .expect(201);
  const customRaw = JSON.stringify(customRes.body);
  assert.ok(!customRaw.includes('solutionMovesUci'));
  assert.ok(!customRaw.includes('solutionSan'));
  assert.ok(!customRaw.includes('tacticalMotifNotes'));

  const detourRes = await studentAgent
    .post(`/api/v1/chess/sessions/${sessionId}/detour`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ targetSkillId: 'chess_hanging_piece' })
    .expect(201);
  const detourRaw = JSON.stringify(detourRes.body);
  assert.ok(!detourRaw.includes('solutionMovesUci'));
  assert.ok(!detourRaw.includes('solutionSan'));
  assert.ok(!detourRaw.includes('tacticalMotifNotes'));
  assert.ok(!detourRaw.includes(SECRET_SAN));
  assert.ok(!detourRaw.includes(SECRET_MOTIF));

  const socraticSvc = module.get(SocraticService);
  const exportedSessions = await socraticSvc.listSessionsForAccount(loginRes.body.account.id);
  const exportRaw = JSON.stringify(exportedSessions);
  assert.ok(!exportRaw.includes('solutionMovesUci'));
  assert.ok(!exportRaw.includes('solutionSan'));
  assert.ok(!exportRaw.includes('tacticalMotifNotes'));
  assert.ok(!exportRaw.includes(SECRET_SAN));
  assert.ok(!exportRaw.includes(SECRET_MOTIF));
});
