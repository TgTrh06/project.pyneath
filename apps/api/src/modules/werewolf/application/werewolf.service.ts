import { randomUUID } from 'node:crypto';
import type {
  AccountRole,
  CreateWerewolfRoomInput,
  JoinWerewolfRoomInput,
  PostWerewolfMessageInput,
  RunTournamentInput,
  SubmitWerewolfActionInput,
  UpdateWerewolfRoomConfigInput,
  WerewolfAgentStrategy,
  WerewolfAiPersona,
  WerewolfGodView,
  WerewolfRoomSummary,
  WerewolfRoomView,
  WerewolfTournamentReport,
} from '@pyneath/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import {
  canAccountAccessGodView,
  defaultRolesForCount,
  projectGodViewFromState,
  projectRoomViewForAccount,
  resolveHouseRules,
  type EngineGameState,
  type EngineMessage,
  type EngineSeatState,
} from '../domain/werewolf.types';
import type {
  WerewolfAgentClient,
  WerewolfPrivacyAccess,
  WerewolfRealtimeEvents,
  WerewolfRepository,
} from './werewolf.ports';

const AI_NAMES = [
  'Chồn Sương',
  'Thông Xanh',
  'Cáo Đỏ',
  'Cú Đêm',
  'Sóc Nâu',
  'Hươu Sao',
  'Rêu Bạc',
  'Gió Núi',
];

export const AI_PERSONAS: readonly WerewolfAiPersona[] = [
  'analytical',
  'aggressive',
  'cautious',
  'deceptive',
  'empathic',
];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class WerewolfService implements WerewolfPrivacyAccess {
  constructor(
    private readonly repository: WerewolfRepository,
    private readonly agent: WerewolfAgentClient,
    private readonly realtime: WerewolfRealtimeEvents,
    private readonly clock: Clock,
  ) {}

  listRoomsForAccount(accountId: string): Promise<WerewolfRoomSummary[]> {
    return this.repository.listOwnedOrJoinedRooms(accountId);
  }

  listLobbyRooms(accountId: string): Promise<WerewolfRoomSummary[]> {
    return this.repository.listRooms(accountId);
  }

  async createRoom(
    accountId: string,
    email: string,
    input: CreateWerewolfRoomInput,
  ): Promise<EngineGameState> {
    const now = this.clock.now().toISOString();
    const roomId = randomUUID();
    const roles = input.roleSet ?? defaultRolesForCount(input.maxPlayers);
    if (roles.length !== input.maxPlayers) {
      throw new BusinessError('VALIDATION_FAILED');
    }
    const strategy: WerewolfAgentStrategy = input.aiStrategy ?? 'tom_multi_agent';
    const houseRules = resolveHouseRules(input.houseRules);
    const hostDisplay = (input.displayName?.trim() || email.split('@')[0] || 'Chủ Phòng').slice(0, 60);
    const seats: EngineSeatState[] = [];

    if (input.mode !== 'ai_arena') {
      seats.push({
        id: `seat-${randomUUID().slice(0, 8)}`,
        seatIndex: 0,
        accountId,
        displayName: hostDisplay,
        isAi: false,
        aiStrategy: null,
        aiPersona: null,
        role: 'villager',
        alive: true,
        revealedRole: null,
        suspicionMatrix: {},
      });
    }

    if (input.mode === 'human_ai_mix' || input.mode === 'ai_arena') {
      const targetTotal = input.maxPlayers;
      while (seats.length < targetTotal) {
        const idx = seats.length;
        seats.push({
          id: `seat-${randomUUID().slice(0, 8)}`,
          seatIndex: idx,
          accountId: null,
          displayName: `${AI_NAMES[idx % AI_NAMES.length]} (AI)`,
          isAi: true,
          aiStrategy: strategy,
          aiPersona: AI_PERSONAS[idx % AI_PERSONAS.length],
          role: 'villager',
          alive: true,
          revealedRole: null,
          suspicionMatrix: {},
        });
      }
    }

    const initialState: EngineGameState = {
      roomId,
      code: generateRoomCode(),
      title: input.title.trim(),
      hostAccountId: accountId,
      mode: input.mode,
      status: 'lobby',
      phase: 'lobby',
      dayNumber: 0,
      version: 1,
      winner: null,
      maxPlayers: input.maxPlayers,
      roleSet: roles,
      houseRules,
      seats,
      messages: [
        {
          id: `msg-${randomUUID().slice(0, 12)}`,
          roomId,
          dayNumber: 0,
          phase: 'lobby',
          channel: 'system',
          senderSeatId: null,
          senderName: 'Quản Trò Chồn Thông',
          content: `Bàn "${input.title.trim()}" đã được dựng dưới tán thông. Chờ đủ ${input.maxPlayers} người để bắt đầu.`,
          threadId: null,
          citedMessageIds: [],
          privateThought: null,
          suspicionSnapshot: null,
          createdAt: now,
        },
      ],
      threads: [],
      votes: [],
      gmNarration: 'Chào mừng đến sảnh rừng thông Pyneath. Kiểm tra đội hình vai trò trước khi màn đêm buông xuống.',
      suspicionHistory: [],
      detectiveReport: null,
      seerInspections: {},
      guardLastProtectedSeatId: null,
      witchHealAvailable: roles.includes('witch'),
      witchPoisonAvailable: roles.includes('witch'),
      nightWolfVotes: {},
      nightSeerTarget: null,
      nightGuardTarget: null,
      nightWitchHealUsed: false,
      nightWitchPoisonTarget: null,
      nightWitchDecided: false,
      dayVoteSubmitted: {},
      hunterPendingSeatId: null,
      pendingPhaseAfterHunter: null,
      securityAudit: { blockedInjectionCount: 0, blockedLeakCount: 0 },
      createdAt: now,
      updatedAt: now,
    };

    const created = await this.repository.createRoom(initialState);
    this.realtime.publishRoomUpdated({ roomId: created.roomId, state: created, reason: 'room_created' });
    return created;
  }

  async joinRoom(
    accountId: string,
    accountRole: AccountRole,
    email: string,
    target: { roomId?: string; code?: string },
    input: JoinWerewolfRoomInput,
  ): Promise<WerewolfRoomView & { roomId: string }> {
    const state = target.roomId
      ? await this.repository.findRoomById(target.roomId)
      : target.code
        ? await this.repository.findRoomByCode(target.code.trim().toUpperCase())
        : undefined;
    if (!state) throw new BusinessError('NOT_FOUND');

    const alreadySeated = state.seats.find(s => s.accountId === accountId);
    if (alreadySeated) {
      return { ...projectRoomViewForAccount(state, accountId, accountRole), roomId: state.roomId };
    }
    if (state.status !== 'lobby') {
      throw new BusinessError('STATE_CONFLICT');
    }

    const displayName = (input.displayName?.trim() || email.split('@')[0] || `Dân ${state.seats.length + 1}`).slice(0, 60);
    const nextState: EngineGameState = structuredClone(state);
    if (nextState.seats.length < nextState.maxPlayers) {
      nextState.seats.push({
        id: `seat-${randomUUID().slice(0, 8)}`,
        seatIndex: nextState.seats.length,
        accountId,
        displayName,
        isAi: false,
        aiStrategy: null,
        aiPersona: null,
        role: 'villager',
        alive: true,
        revealedRole: null,
        suspicionMatrix: {},
      });
    } else if (nextState.mode === 'human_ai_mix') {
      // Allow a real human player to take over an unfilled AI seat in lobby for multiplayer demos
      const aiSlot = [...nextState.seats].reverse().find(s => s.isAi);
      if (!aiSlot) throw new BusinessError('STATE_CONFLICT');
      aiSlot.accountId = accountId;
      aiSlot.displayName = displayName;
      aiSlot.isAi = false;
      aiSlot.aiStrategy = null;
      aiSlot.aiPersona = null;
    } else {
      throw new BusinessError('STATE_CONFLICT');
    }

    nextState.version += 1;
    nextState.updatedAt = this.clock.now().toISOString();
    nextState.messages.push({
      id: `msg-${randomUUID().slice(0, 12)}`,
      roomId: nextState.roomId,
      dayNumber: 0,
      phase: 'lobby',
      channel: 'system',
      senderSeatId: null,
      senderName: 'Quản Trò Chồn Thông',
      content: `${displayName} đã bước vào sảnh làng rừng thông.`,
      threadId: null,
      citedMessageIds: [],
      privateThought: null,
      suspicionSnapshot: null,
      createdAt: nextState.updatedAt,
    });

    const saved = await this.repository.saveRoomState(nextState.roomId, state.version, nextState);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId: nextState.roomId, state: nextState, reason: 'player_joined' });
    return { ...projectRoomViewForAccount(nextState, accountId, accountRole), roomId: nextState.roomId };
  }

  async getRoomView(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    return projectRoomViewForAccount(state, accountId, accountRole);
  }

  async getRawRoomState(roomId: string): Promise<EngineGameState | undefined> {
    return this.repository.findRoomById(roomId);
  }

  projectFromState(state: EngineGameState, accountId: string, accountRole: AccountRole): WerewolfRoomView {
    return projectRoomViewForAccount(state, accountId, accountRole);
  }

  async updateRoomConfig(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
    input: UpdateWerewolfRoomConfigInput,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    if (state.status !== 'lobby') throw new BusinessError('STATE_CONFLICT');
    if (state.hostAccountId !== accountId && accountRole !== 'admin') {
      throw new BusinessError('FORBIDDEN');
    }

    const nextMaxPlayers = input.maxPlayers ?? state.maxPlayers;
    const humanSeats = state.seats.filter(s => !s.isAi);
    if (humanSeats.length > nextMaxPlayers) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const nextRoleSet = input.roleSet
      ? [...input.roleSet]
      : input.maxPlayers !== undefined && input.maxPlayers !== state.maxPlayers
        ? defaultRolesForCount(nextMaxPlayers)
        : [...state.roleSet];

    const wolfCount = nextRoleSet.filter(r => r === 'werewolf').length;
    if (nextRoleSet.length !== nextMaxPlayers || wolfCount < 1 || wolfCount >= nextMaxPlayers - wolfCount) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const existingStrategy = state.seats.find(s => s.isAi)?.aiStrategy ?? 'tom_multi_agent';
    const nextStrategy: WerewolfAgentStrategy = input.aiStrategy ?? existingStrategy;
    const nextHouseRules = resolveHouseRules({
      ...resolveHouseRules(state.houseRules),
      ...(input.houseRules ?? {}),
    });
    let nextSeats: EngineSeatState[] = state.seats.map(s => ({
      ...s,
      aiStrategy: s.isAi ? nextStrategy : null,
      aiPersona: s.isAi ? (s.aiPersona ?? AI_PERSONAS[s.seatIndex % AI_PERSONAS.length]) : null,
    }));

    if (input.fillAiSeats === false) {
      nextSeats = nextSeats.filter(s => !s.isAi);
    } else if (input.fillAiSeats === true) {
      const usedNames = new Set(nextSeats.map(s => s.displayName));
      let counter = 0;
      while (nextSeats.length < nextMaxPlayers) {
        const candidateBase = AI_NAMES[(nextSeats.length + counter) % AI_NAMES.length];
        const candidate = `${candidateBase} (AI)`;
        const displayName = usedNames.has(candidate) ? `${candidateBase} ${counter + 2} (AI)` : candidate;
        usedNames.add(displayName);
        counter += 1;
        nextSeats.push({
          id: `seat-${randomUUID().slice(0, 8)}`,
          seatIndex: nextSeats.length,
          accountId: null,
          displayName,
          isAi: true,
          aiStrategy: nextStrategy,
          aiPersona: AI_PERSONAS[nextSeats.length % AI_PERSONAS.length],
          role: 'villager',
          alive: true,
          revealedRole: null,
          suspicionMatrix: {},
        });
      }
    }

    while (nextSeats.length > nextMaxPlayers) {
      const lastAiIdx = [...nextSeats].reverse().findIndex(s => s.isAi);
      if (lastAiIdx === -1) break;
      const removeIdx = nextSeats.length - 1 - lastAiIdx;
      nextSeats.splice(removeIdx, 1);
    }

    nextSeats = nextSeats.map((s, idx) => ({ ...s, seatIndex: idx }));

    const now = this.clock.now().toISOString();
    const nextState: EngineGameState = {
      ...structuredClone(state),
      maxPlayers: nextMaxPlayers,
      roleSet: nextRoleSet,
      houseRules: nextHouseRules,
      seats: nextSeats,
      suspicionHistory: state.suspicionHistory ?? [],
      detectiveReport: state.detectiveReport ?? null,
      witchHealAvailable: nextRoleSet.includes('witch'),
      witchPoisonAvailable: nextRoleSet.includes('witch'),
      version: state.version + 1,
      updatedAt: now,
    };

    const saved = await this.repository.saveRoomState(roomId, state.version, nextState);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId, state: nextState, reason: 'room_config_updated' });
    return projectRoomViewForAccount(nextState, accountId, accountRole);
  }

  async rematchRoom(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
    email: string,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    if (state.status !== 'finished') throw new BusinessError('STATE_CONFLICT');
    const existingSeat = state.seats.find(s => s.accountId === accountId);
    if (state.hostAccountId !== accountId && accountRole !== 'admin' && !existingSeat) {
      throw new BusinessError('FORBIDDEN');
    }
    const existingAiStrategy = state.seats.find(s => s.isAi)?.aiStrategy ?? 'tom_multi_agent';
    const created = await this.createRoom(accountId, email, {
      title: state.title,
      mode: state.mode,
      maxPlayers: state.maxPlayers,
      roleSet: state.roleSet,
      aiStrategy: existingAiStrategy,
      houseRules: resolveHouseRules(state.houseRules),
      displayName: existingSeat?.displayName,
    });
    return projectRoomViewForAccount(created, accountId, accountRole);
  }

  async startRoom(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
    seed?: number,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    if (state.hostAccountId !== accountId && accountRole !== 'admin') {
      throw new BusinessError('FORBIDDEN');
    }
    const transition = await this.agent.startGame(state, seed);
    const saved = await this.repository.saveRoomState(roomId, state.version, transition.state);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId, state: transition.state, reason: 'game_started' });
    return projectRoomViewForAccount(transition.state, accountId, accountRole);
  }

  async submitAction(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
    input: SubmitWerewolfActionInput,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    const seat = state.seats.find(s => s.accountId === accountId);
    if (!seat) throw new BusinessError('FORBIDDEN');

    const transition = await this.agent.submitAction(
      state,
      seat.id,
      input.actionType,
      input.targetSeatId,
      input.reason,
    );
    const saved = await this.repository.saveRoomState(roomId, state.version, transition.state);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId, state: transition.state, reason: 'action_submitted' });
    return projectRoomViewForAccount(transition.state, accountId, accountRole);
  }

  async postMessage(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
    input: PostWerewolfMessageInput,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    const seat = state.seats.find(s => s.accountId === accountId);
    if (!seat) throw new BusinessError('FORBIDDEN');
    if (state.status === 'in_progress' && !seat.alive) {
      throw new BusinessError('FORBIDDEN');
    }
    if (input.channel === 'werewolf') {
      if (state.status === 'lobby' || seat.role !== 'werewolf') {
        throw new BusinessError('FORBIDDEN');
      }
    }

    const scan = await this.agent.scanMessage(state, input.channel, input.content);
    const nextState: EngineGameState = structuredClone(state);
    if (scan.isInjection) {
      nextState.securityAudit.blockedInjectionCount += 1;
    }
    if (scan.blockedLeak) {
      nextState.securityAudit.blockedLeakCount += 1;
    }

    const now = this.clock.now().toISOString();
    const message: EngineMessage = {
      id: `msg-${randomUUID().slice(0, 12)}`,
      roomId: nextState.roomId,
      dayNumber: nextState.dayNumber,
      phase: nextState.phase,
      channel: input.channel,
      senderSeatId: scan.isInjection ? null : seat.id,
      senderName: scan.isInjection ? 'Lá Chắn Quản Trò' : seat.displayName,
      content: scan.safeContent,
      threadId: null,
      citedMessageIds: [],
      privateThought: null,
      suspicionSnapshot: null,
      createdAt: now,
    };
    nextState.messages.push(message);
    nextState.version += 1;
    nextState.updatedAt = now;

    // Refresh LangGraph GM Thread Disentanglement when public discussion messages arrive
    let finalState = nextState;
    if (input.channel === 'public' && nextState.phase === 'day_discussion' && !scan.isInjection) {
      const analyzed = await this.agent.analyzeGm(nextState);
      finalState = analyzed.state;
    }

    const saved = await this.repository.saveRoomState(roomId, state.version, finalState);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId, state: finalState, reason: 'message_posted' });
    return projectRoomViewForAccount(finalState, accountId, accountRole);
  }

  async triggerAiTurn(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
    seed?: number,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    const isSeated = state.seats.some(s => s.accountId === accountId);
    if (state.hostAccountId !== accountId && accountRole !== 'admin' && !isSeated) {
      throw new BusinessError('FORBIDDEN');
    }
    const transition = await this.agent.runAiTurn(state, seed);
    const saved = await this.repository.saveRoomState(roomId, state.version, transition.state);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId, state: transition.state, reason: 'ai_turn_completed' });
    return projectRoomViewForAccount(transition.state, accountId, accountRole);
  }

  async advancePhase(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
  ): Promise<WerewolfRoomView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    if (state.hostAccountId !== accountId && accountRole !== 'admin') {
      throw new BusinessError('FORBIDDEN');
    }
    const transition = await this.agent.advancePhase(state);
    const saved = await this.repository.saveRoomState(roomId, state.version, transition.state);
    if (!saved) throw new BusinessError('STATE_CONFLICT');
    this.realtime.publishRoomUpdated({ roomId, state: transition.state, reason: 'phase_advanced' });
    return projectRoomViewForAccount(transition.state, accountId, accountRole);
  }

  async getGodView(
    roomId: string,
    accountId: string,
    accountRole: AccountRole,
  ): Promise<WerewolfGodView> {
    const state = await this.repository.findRoomById(roomId);
    if (!state) throw new BusinessError('NOT_FOUND');
    if (!canAccountAccessGodView(state, accountId, accountRole)) {
      throw new BusinessError('FORBIDDEN');
    }
    return projectGodViewFromState(state);
  }

  async runAndSaveTournament(
    accountId: string,
    input: RunTournamentInput,
  ): Promise<WerewolfTournamentReport & { id: string }> {
    const report = await this.agent.runTournament({
      name: input.name,
      gamesPerStrategy: input.gamesPerStrategy,
      playerCount: input.playerCount,
      runPromptInjectionSuite: input.runPromptInjectionSuite ?? true,
    });
    return this.repository.appendTournamentReport(accountId, report);
  }

  listTournaments(): Promise<Array<WerewolfTournamentReport & { id: string }>> {
    return this.repository.listTournaments(12);
  }
}
