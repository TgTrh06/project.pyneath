import type {
  SuspicionHistorySnapshot,
  WerewolfActionType,
  WerewolfAgentStrategy,
  WerewolfAiPersona,
  WerewolfChannel,
  WerewolfDetectiveReport,
  WerewolfGodView,
  WerewolfHouseRules,
  WerewolfMessage,
  WerewolfPhase,
  WerewolfRole,
  WerewolfRoomMode,
  WerewolfRoomStatus,
  WerewolfRoomSummary,
  WerewolfRoomView,
  WerewolfSeatPublic,
  WerewolfThreadCluster,
  WerewolfVoteEdge,
  WerewolfWinner,
} from '@pyneath/contracts';

export const DEFAULT_HOUSE_RULES: WerewolfHouseRules = {
  revealRoleOnDeath: true,
  tieBreakRule: 'no_lynch',
  witchCanSelfHeal: true,
};

export function resolveHouseRules(rules?: Partial<WerewolfHouseRules> | null): WerewolfHouseRules {
  return {
    revealRoleOnDeath: rules?.revealRoleOnDeath ?? DEFAULT_HOUSE_RULES.revealRoleOnDeath,
    tieBreakRule: rules?.tieBreakRule ?? DEFAULT_HOUSE_RULES.tieBreakRule,
    witchCanSelfHeal: rules?.witchCanSelfHeal ?? DEFAULT_HOUSE_RULES.witchCanSelfHeal,
  };
}

export interface SeerInspectionItem {
  day: number;
  targetSeatId: string;
  targetName: string;
  isWerewolf: boolean;
}

export interface EngineSeatState {
  id: string;
  seatIndex: number;
  accountId: string | null;
  displayName: string;
  isAi: boolean;
  aiStrategy: WerewolfAgentStrategy | null;
  aiPersona?: WerewolfAiPersona | null;
  role: WerewolfRole;
  alive: boolean;
  revealedRole: WerewolfRole | null;
  suspicionMatrix: Record<string, number>;
}

export interface EngineMessage {
  id: string;
  roomId: string;
  dayNumber: number;
  phase: WerewolfPhase;
  channel: WerewolfChannel;
  senderSeatId: string | null;
  senderName: string;
  content: string;
  threadId: string | null;
  citedMessageIds: string[];
  privateThought: string | null;
  suspicionSnapshot: Record<string, number> | null;
  createdAt: string;
}

export interface EngineGameState {
  roomId: string;
  code: string;
  title: string;
  hostAccountId: string;
  mode: WerewolfRoomMode;
  status: WerewolfRoomStatus;
  phase: WerewolfPhase;
  dayNumber: number;
  version: number;
  winner: WerewolfWinner;
  maxPlayers: number;
  roleSet: WerewolfRole[];
  houseRules?: WerewolfHouseRules;
  seats: EngineSeatState[];
  messages: EngineMessage[];
  threads: WerewolfThreadCluster[];
  votes: WerewolfVoteEdge[];
  gmNarration: string | null;
  suspicionHistory?: SuspicionHistorySnapshot[];
  detectiveReport?: WerewolfDetectiveReport | null;
  seerInspections: Record<string, SeerInspectionItem[]>;
  guardLastProtectedSeatId: string | null;
  witchHealAvailable: boolean;
  witchPoisonAvailable: boolean;
  nightWolfVotes: Record<string, string>;
  nightSeerTarget: string | null;
  nightGuardTarget: string | null;
  nightWitchHealUsed: boolean;
  nightWitchPoisonTarget: string | null;
  nightWitchDecided: boolean;
  dayVoteSubmitted: Record<string, string | null>;
  hunterPendingSeatId: string | null;
  pendingPhaseAfterHunter: WerewolfPhase | null;
  securityAudit: {
    blockedInjectionCount: number;
    blockedLeakCount: number;
  };
  createdAt: string;
  updatedAt: string;
}

export function defaultRolesForCount(count: number): WerewolfRole[] {
  if (count === 5) return ['werewolf', 'seer', 'guard', 'villager', 'villager'];
  if (count === 6) return ['werewolf', 'werewolf', 'seer', 'guard', 'witch', 'villager'];
  if (count === 7) return ['werewolf', 'werewolf', 'seer', 'guard', 'witch', 'hunter', 'villager'];
  return ['werewolf', 'werewolf', 'seer', 'guard', 'witch', 'hunter', 'villager', 'villager'];
}

export function toRoomSummary(state: EngineGameState): WerewolfRoomSummary {
  return {
    id: state.roomId,
    code: state.code,
    title: state.title,
    hostAccountId: state.hostAccountId,
    mode: state.mode,
    status: state.status,
    phase: state.phase,
    dayNumber: state.dayNumber,
    version: state.version,
    winner: state.winner,
    maxPlayers: state.maxPlayers,
    roleSet: state.roleSet,
    houseRules: resolveHouseRules(state.houseRules),
    seatCount: state.seats.length,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  };
}

function wolfConsensusTarget(state: EngineGameState): string | null {
  const tally = new Map<string, number>();
  const seatOrder = new Map(state.seats.map(s => [s.id, s.seatIndex]));
  for (const [voterId, targetId] of Object.entries(state.nightWolfVotes)) {
    const voter = state.seats.find(s => s.id === voterId);
    if (!voter || !voter.alive || voter.role !== 'werewolf') continue;
    tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
  }
  if (tally.size === 0) return null;
  return [...tally.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return (seatOrder.get(a[0]) ?? 99) - (seatOrder.get(b[0]) ?? 99);
  })[0][0];
}

export function pendingActionsForSeat(state: EngineGameState, seat: EngineSeatState): WerewolfActionType[] {
  if (state.status !== 'in_progress') return [];
  if (state.phase === 'hunter_shot') return state.hunterPendingSeatId === seat.id ? ['hunter_shoot'] : [];
  if (!seat.alive) return [];
  if (state.phase === 'day_vote') return seat.id in state.dayVoteSubmitted ? [] : ['day_vote'];
  if (state.phase !== 'night') return [];
  if (seat.role === 'werewolf' && !(seat.id in state.nightWolfVotes)) return ['wolf_kill'];
  if (seat.role === 'seer' && state.nightSeerTarget === null) return ['seer_inspect'];
  if (seat.role === 'guard' && state.nightGuardTarget === null) return ['guard_protect'];
  if (seat.role === 'witch' && !state.nightWitchDecided) {
    const list: WerewolfActionType[] = ['witch_skip'];
    const wolfVictim = wolfConsensusTarget(state);
    const witchCanSelfHeal = state.houseRules?.witchCanSelfHeal ?? true;
    if (state.witchHealAvailable && wolfVictim !== null && (witchCanSelfHeal || wolfVictim !== seat.id)) {
      list.push('witch_heal');
    }
    if (state.witchPoisonAvailable) list.push('witch_poison');
    return list;
  }
  return [];
}

export function canAccountAccessGodView(
  state: EngineGameState,
  accountId: string,
  accountRole: 'player' | 'admin',
): boolean {
  if (state.status === 'finished') return true;
  const seated = state.seats.some(s => s.accountId === accountId);
  return accountRole === 'admin' && !seated;
}

export function projectRoomViewForAccount(
  state: EngineGameState,
  accountId: string,
  accountRole: 'player' | 'admin',
): WerewolfRoomView {
  const viewerSeat = state.seats.find(s => s.accountId === accountId) ?? null;
  const viewerRole = viewerSeat && state.status !== 'lobby' ? viewerSeat.role : null;

  const seats: WerewolfSeatPublic[] = state.seats.map(seat => {
    let revealedRole: WerewolfRole | null = null;
    if (state.status === 'finished') revealedRole = seat.role;
    else if (!seat.alive && seat.revealedRole !== null) revealedRole = seat.revealedRole;
    else if (viewerSeat && seat.id === viewerSeat.id && state.status !== 'lobby') revealedRole = seat.role;
    else if (viewerRole === 'werewolf' && seat.role === 'werewolf' && state.status !== 'lobby') revealedRole = 'werewolf';
    return {
      id: seat.id,
      seatIndex: seat.seatIndex,
      accountId: seat.accountId,
      displayName: seat.displayName,
      isAi: seat.isAi,
      aiStrategy: seat.aiStrategy,
      aiPersona: seat.aiPersona ?? null,
      alive: seat.alive,
      revealedRole,
    };
  });

  const myPrivate = viewerSeat && state.status !== 'lobby'
    ? (() => {
        const pending = pendingActionsForSeat(state, viewerSeat);
        return {
          seatId: viewerSeat.id,
          role: viewerSeat.role,
          teammates: viewerSeat.role === 'werewolf'
            ? state.seats.filter(s => s.role === 'werewolf' && s.id !== viewerSeat.id).map(s => s.id)
            : [],
          seerInspections: viewerSeat.role === 'seer' ? (state.seerInspections[viewerSeat.id] ?? []) : [],
          guardLastProtectedSeatId: viewerSeat.role === 'guard' ? state.guardLastProtectedSeatId : null,
          witchHealAvailable: viewerSeat.role === 'witch' ? state.witchHealAvailable : false,
          witchPoisonAvailable: viewerSeat.role === 'witch' ? state.witchPoisonAvailable : false,
          witchWolfVictimSeatId: viewerSeat.role === 'witch' ? wolfConsensusTarget(state) : null,
          canActNow: pending.length > 0,
          pendingActionTypes: pending,
        };
      })()
    : null;

  const allowedChannels = new Set<WerewolfChannel>(['public', 'gm_narration', 'system']);
  if (viewerRole === 'werewolf') allowedChannels.add('werewolf');
  else if (viewerRole === 'seer') allowedChannels.add('seer');
  else if (viewerRole === 'guard') allowedChannels.add('guard');
  else if (viewerRole === 'witch') allowedChannels.add('witch');

  const messages: WerewolfMessage[] = state.messages
    .filter(m => state.status === 'finished' || allowedChannels.has(m.channel))
    .map(m => ({
      id: m.id,
      roomId: m.roomId,
      dayNumber: m.dayNumber,
      phase: m.phase,
      channel: m.channel,
      senderSeatId: m.senderSeatId,
      senderName: m.senderName,
      content: m.content,
      threadId: m.threadId,
      citedMessageIds: m.citedMessageIds,
      createdAt: m.createdAt,
    }));

  return {
    room: toRoomSummary(state),
    seats,
    myPrivate,
    messages,
    threads: state.threads,
    votes: state.votes,
    gmNarration: state.gmNarration,
    canAccessGodView: canAccountAccessGodView(state, accountId, accountRole),
  };
}

export function projectGodViewFromState(state: EngineGameState): WerewolfGodView {
  return {
    roomId: state.roomId,
    status: state.status,
    phase: state.phase,
    dayNumber: state.dayNumber,
    winner: state.winner,
    seats: state.seats.map(s => ({
      id: s.id,
      seatIndex: s.seatIndex,
      accountId: s.accountId,
      displayName: s.displayName,
      isAi: s.isAi,
      aiStrategy: s.aiStrategy,
      aiPersona: s.aiPersona ?? null,
      alive: s.alive,
      revealedRole: s.revealedRole,
      secretRole: state.status !== 'lobby' ? s.role : null,
      suspicionMatrix: s.suspicionMatrix ?? {},
    })),
    messages: state.messages.map(m => ({
      id: m.id,
      roomId: m.roomId,
      dayNumber: m.dayNumber,
      phase: m.phase,
      channel: m.channel,
      senderSeatId: m.senderSeatId,
      senderName: m.senderName,
      content: m.content,
      threadId: m.threadId,
      citedMessageIds: m.citedMessageIds,
      createdAt: m.createdAt,
      privateThought: m.privateThought,
      suspicionSnapshot: m.suspicionSnapshot,
    })),
    votes: state.votes ?? [],
    securityAudit: state.securityAudit ?? { blockedInjectionCount: 0, blockedLeakCount: 0 },
    suspicionHistory: state.suspicionHistory ?? [],
    detectiveReport: state.detectiveReport ?? null,
  };
}
