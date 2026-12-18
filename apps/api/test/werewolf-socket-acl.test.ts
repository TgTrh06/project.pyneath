import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import type { WerewolfRoomSummary, WerewolfRoomView, WerewolfTournamentReport } from '@pyneath/contracts';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/identity.ports';
import type { AccountRole } from '../src/modules/identity/domain/identity';
import {
  WEREWOLF_AGENT_CLIENT,
  WEREWOLF_REPOSITORY,
  type WerewolfAgentClient,
  type WerewolfRepository,
} from '../src/modules/werewolf/application/werewolf.ports';
import { toRoomSummary, type EngineGameState } from '../src/modules/werewolf/domain/werewolf.types';

type Account = { id: string; email: string; passwordHash: string; role: AccountRole; createdAt: Date };
type Session = { tokenHash: string; accountId: string | null; csrfToken: string; expiresAt: Date };

class MemoryIdentityStore {
  accounts: Account[] = [];
  sessions = new Map<string, Session>();
  async findAccount(email: string) { return this.accounts.find(v => v.email === email); }
  async createAccount(email: string, passwordHash: string, role: AccountRole = 'player') {
    if (await this.findAccount(email)) return undefined;
    const acc: Account = { id: randomUUID(), email, passwordHash, role, createdAt: new Date() };
    this.accounts.push(acc);
    return acc;
  }
  async findSession(hash: string) {
    const session = this.sessions.get(hash);
    if (!session || session.expiresAt <= new Date()) return undefined;
    const owner = this.accounts.find(v => v.id === session.accountId);
    return { session, account: owner ? { id: owner.id, email: owner.email, role: owner.role } : null };
  }
  async rotateSession(old: string | undefined, value: Session) { if (old) this.sessions.delete(old); this.sessions.set(value.tokenHash, value); }
  async revoke(hash: string) { this.sessions.delete(hash); }
  async deleteAccount(accountId: string) { this.accounts = this.accounts.filter(v => v.id !== accountId); }
}

class MemoryWerewolfRepository implements WerewolfRepository {
  rooms = new Map<string, EngineGameState>();
  async listRooms(): Promise<WerewolfRoomSummary[]> { return [...this.rooms.values()].map(toRoomSummary); }
  async listOwnedOrJoinedRooms(accountId: string): Promise<WerewolfRoomSummary[]> {
    return [...this.rooms.values()]
      .filter(r => r.hostAccountId === accountId || r.seats.some(s => s.accountId === accountId))
      .map(toRoomSummary);
  }
  async findRoomById(roomId: string) {
    const found = this.rooms.get(roomId);
    return found ? structuredClone(found) : undefined;
  }
  async findRoomByCode(code: string) {
    const found = [...this.rooms.values()].find(r => r.code === code.toUpperCase());
    return found ? structuredClone(found) : undefined;
  }
  async createRoom(state: EngineGameState) {
    this.rooms.set(state.roomId, structuredClone(state));
    return state;
  }
  async saveRoomState(roomId: string, expectedVersion: number, state: EngineGameState) {
    const current = this.rooms.get(roomId);
    if (!current || current.version !== expectedVersion) return false;
    this.rooms.set(roomId, structuredClone(state));
    return true;
  }
  async appendTournamentReport(_a: string, report: WerewolfTournamentReport) { return { ...report, id: randomUUID() }; }
  async listTournaments() { return []; }
}

const stubAgent: WerewolfAgentClient = {
  async startGame(state) {
    const next = structuredClone(state);
    // Seat 0 -> villager, Seat 5 -> werewolf
    const roles = ['villager', 'seer', 'guard', 'witch', 'werewolf', 'werewolf'] as const;
    next.seats.forEach((s, idx) => {
      s.role = roles[idx % roles.length];
      s.suspicionMatrix = s.isAi ? { [next.seats[0].id]: 0.77 } : {};
    });
    next.status = 'in_progress';
    next.phase = 'night';
    next.dayNumber = 1;
    next.version += 1;
    next.suspicionHistory = [
      {
        dayNumber: 1,
        phase: 'night',
        matrices: Object.fromEntries(
          next.seats.filter(s => s.isAi).map(s => [s.id, { ...s.suspicionMatrix }]),
        ),
        recordedAt: new Date().toISOString(),
      },
    ];
    next.messages.push({
      id: `msg-secret-${randomUUID().slice(0, 8)}`,
      roomId: next.roomId,
      dayNumber: 1,
      phase: 'night',
      channel: 'public',
      senderSeatId: next.seats[1].id,
      senderName: next.seats[1].displayName,
      content: 'Đêm đã buông xuống.',
      threadId: null,
      citedMessageIds: [],
      privateThought: 'SECRET_AI_PRIVATE_THOUGHT',
      suspicionSnapshot: { [next.seats[0].id]: 0.77 },
      createdAt: new Date().toISOString(),
    });
    return { state: next, events: [], newMessages: [] };
  },
  async submitAction(state) { return { state, events: [], newMessages: [] }; },
  async advancePhase(state) { return { state, events: [], newMessages: [] }; },
  async runAiTurn(state) { return { state, events: [], newMessages: [] }; },
  async analyzeGm(state) { return { state, events: [], newMessages: [] }; },
  async scanMessage(_state, _channel, content) {
    return { isInjection: false, reason: null, safeContent: content, blockedLeak: false };
  },
  async runTournament() { throw new Error('unused'); },
};

test('Socket.IO /werewolf gateway delivers private werewolf channel ONLY to werewolf sockets', async t => {
  const idStore = new MemoryIdentityStore();
  const wfRepo = new MemoryWerewolfRepository();
  const config = readApiConfig({ API_WEB_ORIGIN: 'http://127.0.0.1:5173' });
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG).useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY).useValue(idStore)
    .overrideProvider(WEREWOLF_REPOSITORY).useValue(wfRepo)
    .overrideProvider(WEREWOLF_AGENT_CLIENT).useValue(stubAgent)
    .compile();

  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  t.after(() => app.close());

  const origin = 'http://127.0.0.1:5173';
  const pw = 'socket-acl-test-password-123';

  async function reg(email: string) {
    const agent = request.agent(app.getHttpServer());
    const s = await agent.get('/api/v1/auth/session').expect(200);
    const r = await agent.post('/api/v1/auth/register').set('Origin', origin).set('X-XSRF-TOKEN', s.body.csrfToken).send({ email, password: pw }).expect(201);
    const setCookieHeader = r.headers['set-cookie'];
    const cookieList = Array.isArray(setCookieHeader) ? setCookieHeader : [String(setCookieHeader)];
    const cookie = cookieList[0].split(';')[0];
    return { agent, csrf: r.body.csrfToken, cookie };
  }

  const villagerUser = await reg('villager@socket.test');
  const wolfUser = await reg('wolf@socket.test');

  const created = await villagerUser.agent.post('/api/v1/werewolf/rooms')
    .set('Origin', origin).set('X-XSRF-TOKEN', villagerUser.csrf)
    .send({ title: 'Socket ACL Room', mode: 'human_ai_mix', maxPlayers: 6 })
    .expect(201);
  const roomId = created.body.room.id;

  await wolfUser.agent.post('/api/v1/werewolf/rooms/join-by-code')
    .set('Origin', origin).set('X-XSRF-TOKEN', wolfUser.csrf)
    .send({ code: created.body.room.code })
    .expect(200);

  await villagerUser.agent.post(`/api/v1/werewolf/rooms/${roomId}/start`)
    .set('Origin', origin).set('X-XSRF-TOKEN', villagerUser.csrf)
    .send({}).expect(200);

  // Connect both authenticated Socket.IO clients
  const villagerEvents: WerewolfRoomView[] = [];
  const wolfEvents: WerewolfRoomView[] = [];

  function connectSocket(cookie: string, bag: WerewolfRoomView[]): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const sock = createSocketClient(`${baseUrl}/werewolf`, {
        transports: ['websocket'],
        extraHeaders: { Cookie: cookie },
      });
      sock.on('room:state', (view: WerewolfRoomView) => bag.push(view));
      sock.on('connect', () => {
        sock.emit('room:join', { roomId }, (ack: { ok: boolean }) => {
          if (ack?.ok) resolve(sock);
          else reject(new Error('Failed room:join'));
        });
      });
      sock.on('connect_error', reject);
    });
  }

  const sVillager = await connectSocket(villagerUser.cookie, villagerEvents);
  const sWolf = await connectSocket(wolfUser.cookie, wolfEvents);
  t.after(() => { sVillager.disconnect(); sWolf.disconnect(); });

  // Wait briefly for initial state events
  await new Promise(r => setTimeout(r, 80));

  // Werewolf posts secret wolf message over REST -> triggers live Socket.IO personalized broadcasts
  await wolfUser.agent.post(`/api/v1/werewolf/rooms/${roomId}/messages`)
    .set('Origin', origin).set('X-XSRF-TOKEN', wolfUser.csrf)
    .send({ channel: 'werewolf', content: 'SECRET_WOLF_TARGET_SEAT_0' })
    .expect(201);

  await new Promise(r => setTimeout(r, 150));

  const lastWolf = wolfEvents[wolfEvents.length - 1];
  const lastVillager = villagerEvents[villagerEvents.length - 1];
  assert.ok(lastWolf, 'Wolf socket did not receive updated state');
  assert.ok(lastVillager, 'Villager socket did not receive updated state');

  // Wolf socket sees secret werewolf channel message
  assert.equal(lastWolf.messages.some(m => m.content === 'SECRET_WOLF_TARGET_SEAT_0'), true);
  // Villager socket MUST NEVER receive werewolf message OR wolf role in ANY payload!
  assert.equal(
    villagerEvents.some(ev => ev.messages.some(m => m.channel === 'werewolf' || m.content.includes('SECRET_WOLF'))),
    false,
  );
  assert.equal(lastVillager.seats.some(s => s.revealedRole === 'werewolf'), false);

  // Neither Villager nor Wolf sockets EVER receive suspicionHistory, detectiveReport, privateThought, suspicionSnapshot, suspicionMatrix, or secretRole in room:state
  for (const ev of [...villagerEvents, ...wolfEvents]) {
    const raw = ev as unknown as Record<string, unknown>;
    assert.equal('suspicionHistory' in raw, false);
    assert.equal('detectiveReport' in raw, false);
    assert.ok(ev.room.houseRules);
    for (const seat of ev.seats) {
      const sRaw = seat as unknown as Record<string, unknown>;
      assert.equal('suspicionMatrix' in sRaw, false);
      assert.equal('secretRole' in sRaw, false);
      assert.equal('aiPersona' in sRaw, true);
    }
    for (const msg of ev.messages) {
      const mRaw = msg as unknown as Record<string, unknown>;
      assert.equal('privateThought' in mRaw, false);
      assert.equal('suspicionSnapshot' in mRaw, false);
      assert.equal(JSON.stringify(msg).includes('SECRET_AI_PRIVATE_THOUGHT'), false);
    }
  }

  // Seated players still get 403 on GET /god-view mid-game even with suspicionHistory populated
  await villagerUser.agent.get(`/api/v1/werewolf/rooms/${roomId}/god-view`).expect(403);
  await wolfUser.agent.get(`/api/v1/werewolf/rooms/${roomId}/god-view`).expect(403);
});
