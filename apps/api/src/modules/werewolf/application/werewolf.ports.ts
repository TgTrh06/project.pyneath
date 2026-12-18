import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { EventSource } from '../../../shared/kernel/events';
import type { WerewolfRoomSummary, WerewolfTournamentReport } from '@pyneath/contracts';
import type { EngineGameState, EngineMessage } from '../domain/werewolf.types';

export interface WerewolfTransitionResult {
  state: EngineGameState;
  events: Array<Record<string, unknown>>;
  newMessages: EngineMessage[];
}

export interface WerewolfPrivacyAccess {
  listRoomsForAccount(accountId: string): Promise<WerewolfRoomSummary[]>;
}

export const WEREWOLF_PRIVACY_ACCESS = Symbol('WEREWOLF_PRIVACY_ACCESS');

export interface WerewolfRepository {
  listRooms(accountId: string): Promise<WerewolfRoomSummary[]>;
  listOwnedOrJoinedRooms(accountId: string): Promise<WerewolfRoomSummary[]>;
  findRoomById(roomId: string): Promise<EngineGameState | undefined>;
  findRoomByCode(code: string): Promise<EngineGameState | undefined>;
  createRoom(state: EngineGameState, context?: TransactionContext): Promise<EngineGameState>;
  saveRoomState(roomId: string, expectedVersion: number, state: EngineGameState, context?: TransactionContext): Promise<boolean>;
  appendTournamentReport(
    accountId: string,
    report: WerewolfTournamentReport,
  ): Promise<WerewolfTournamentReport & { id: string }>;
  listTournaments(limit?: number): Promise<Array<WerewolfTournamentReport & { id: string }>>;
}

export const WEREWOLF_REPOSITORY = Symbol('WEREWOLF_REPOSITORY');

export interface WerewolfAgentClient {
  startGame(state: EngineGameState, seed?: number): Promise<WerewolfTransitionResult>;
  submitAction(
    state: EngineGameState,
    seatId: string,
    actionType: string,
    targetSeatId: string | null,
    reason?: string,
  ): Promise<WerewolfTransitionResult>;
  advancePhase(state: EngineGameState): Promise<WerewolfTransitionResult>;
  runAiTurn(state: EngineGameState, seed?: number): Promise<WerewolfTransitionResult>;
  analyzeGm(state: EngineGameState, events?: Array<Record<string, unknown>>): Promise<WerewolfTransitionResult>;
  scanMessage(
    state: EngineGameState,
    channel: 'public' | 'werewolf',
    content: string,
  ): Promise<{ isInjection: boolean; reason: string | null; safeContent: string; blockedLeak: boolean }>;
  runTournament(input: {
    name?: string;
    gamesPerStrategy: number;
    playerCount: number;
    seed?: number;
    runPromptInjectionSuite: boolean;
  }): Promise<WerewolfTournamentReport>;
}

export const WEREWOLF_AGENT_CLIENT = Symbol('WEREWOLF_AGENT_CLIENT');

export interface WerewolfRoomRealtimeEvent {
  roomId: string;
  state: EngineGameState;
  reason: string;
}

export interface WerewolfRealtimeEvents {
  readonly roomUpdated: EventSource<WerewolfRoomRealtimeEvent>;
  publishRoomUpdated(event: WerewolfRoomRealtimeEvent): void;
}

export const WEREWOLF_REALTIME_EVENTS = Symbol('WEREWOLF_REALTIME_EVENTS');
