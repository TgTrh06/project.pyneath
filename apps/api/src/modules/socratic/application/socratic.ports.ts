import type {
  AgentPipelineTraceStep,
  BenchmarkMode,
  BktMathTrace,
  BoardAnnotations,
  BotElo,
  ChessBenchmarkReport,
  ChessLanguage,
  ChessSessionView,
  ChessStreamEvent,
  CreateChessPuzzleInput,
  GoalTrack,
  GuardrailAudit,
  HintLevel,
  HintMode,
  MoveQuality,
  PlayerColor,
  PuzzleDifficulty,
  SessionMode,
  UpdateChessPuzzleInput,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type {
  ChessBenchmarkRunRecord,
  ChessGuardrailAuditRecord,
  ChessHitlNoteRecord,
  ChessLearnerProfileRecord,
  ChessMasteryStateRecord,
  ChessMisconceptionRecord,
  ChessPuzzleRecord,
  ChessSessionRecord,
  ChessSkillEdgeRecord,
  ChessSkillRecord,
  ChessTurnRecord,
} from '../domain/socratic.types';

export interface SocraticPrivacyAccess {
  listSessionsForAccount(accountId: string): Promise<ChessSessionView[]>;
}
export const SOCRATIC_PRIVACY_ACCESS = Symbol('SOCRATIC_PRIVACY_ACCESS');

export interface AgentAnalyzeFenResult {
  fen: string;
  sideToMove: PlayerColor;
  evalCp: number;
  bestMoveUci: string;
  bestMoveSan: string;
  skillId: string;
  difficulty: PuzzleDifficulty;
  titleVi: string;
  titleEn: string;
  promptVi: string;
  promptEn: string;
  tacticalMotifNotes: string;
  boardAnnotations: BoardAnnotations;
}

export interface AgentBotMoveResult {
  moveUci: string;
  moveSan: string;
  fenAfter: string;
  evalCp: number;
  isCheckmate: boolean;
  isStalemate: boolean;
  isGameOver: boolean;
}

export interface AgentChessMoveRequest {
  sessionId: string;
  mode: SessionMode;
  botElo?: BotElo | null;
  skillId: string;
  fen: string;
  moveUci: string;
  solutionMovesUci: string[];
  moveIndex: number;
  language: ChessLanguage;
  currentHintLevel: HintLevel;
  requestedHintLevel?: HintLevel;
  turnCount: number;
  history: Array<{ role: 'student' | 'tutor' | 'system'; content: string }>;
  activeMastery: Record<string, number>;
  studentMessage?: string;
  hintMode?: HintMode;
}

export interface AgentChessChatRequest {
  sessionId: string;
  mode: SessionMode;
  skillId: string;
  fen: string;
  solutionMovesUci: string[];
  moveIndex: number;
  studentMessage: string;
  lastRefutationSan?: string | null;
  language: ChessLanguage;
  currentHintLevel: HintLevel;
  requestedHintLevel?: HintLevel;
  turnCount: number;
  history: Array<{ role: 'student' | 'tutor' | 'system'; content: string }>;
  activeMastery: Record<string, number>;
  hintMode?: HintMode;
}

export interface AgentChessTurnResult {
  tutorMessage: string;
  hintLevel: HintLevel;
  moveUci: string | null;
  moveSan: string | null;
  fenAfter: string;
  evalCp: number;
  moveQuality: MoveQuality | null;
  isPuzzleCorrect: boolean;
  isSolved: boolean;
  botReplyUci: string | null;
  botReplySan: string | null;
  misconceptionCode: string | null;
  misconceptionTitle: string | null;
  boardAnnotations: BoardAnnotations;
  bktTrace: BktMathTrace | null;
  guardrailAudit: GuardrailAudit;
  agentPipelineTrace: AgentPipelineTraceStep[];
  detourSuggestedSkillId: string | null;
  activeMastery?: Record<string, number>;
}

export interface SocraticAgentClient {
  getKgStatus(): Promise<{ backend: 'neo4j' | 'memory_fallback' }>;
  analyzeFen(customFen: string, language: ChessLanguage): Promise<AgentAnalyzeFenResult>;
  chooseBotMove(fen: string, botElo: BotElo, seedKey?: string): Promise<AgentBotMoveResult>;
  evaluateMove(input: AgentChessMoveRequest): Promise<AgentChessTurnResult>;
  runChat(input: AgentChessChatRequest): Promise<AgentChessTurnResult>;
  streamChat(
    input: AgentChessChatRequest,
    onEvent: (event: ChessStreamEvent) => void | Promise<void>,
  ): Promise<AgentChessTurnResult>;
  runBenchmarks(mode: BenchmarkMode, maxItems?: number): Promise<ChessBenchmarkReport>;
}
export const SOCRATIC_AGENT_CLIENT = Symbol('SOCRATIC_AGENT_CLIENT');

export interface SocraticRealtimeEvents {
  emitSessionUpdated(session: ChessSessionView): void;
  emitMasteryUpdated(accountId: string, activeMastery: Record<string, number>): void;
}
export const SOCRATIC_REALTIME_EVENTS = Symbol('SOCRATIC_REALTIME_EVENTS');

export interface SocraticRepository {
  listSkills(): Promise<ChessSkillRecord[]>;
  listSkillEdges(): Promise<ChessSkillEdgeRecord[]>;
  listMisconceptions(): Promise<ChessMisconceptionRecord[]>;

  listPuzzles(includeCustomForAccountId?: string): Promise<ChessPuzzleRecord[]>;
  findPuzzleById(puzzleId: string): Promise<ChessPuzzleRecord | undefined>;
  findFoundationalPuzzleForSkill(skillId: string): Promise<ChessPuzzleRecord | undefined>;
  createPuzzle(
    input: CreateChessPuzzleInput & {
      sideToMove: PlayerColor;
      solutionSan: string[];
      isCustom: boolean;
      createdByAccountId: string | null;
    },
    context?: TransactionContext,
  ): Promise<ChessPuzzleRecord>;
  updatePuzzle(
    puzzleId: string,
    input: UpdateChessPuzzleInput & { sideToMove?: PlayerColor; solutionSan?: string[] },
    context?: TransactionContext,
  ): Promise<ChessPuzzleRecord | undefined>;
  deletePuzzle(puzzleId: string, context?: TransactionContext): Promise<boolean>;

  findLearnerProfile(accountId: string): Promise<ChessLearnerProfileRecord | undefined>;
  upsertLearnerProfile(
    profile: {
      accountId: string;
      onboardingCompleted?: boolean;
      goalTrack?: GoalTrack;
      dailyGoalPuzzles?: number;
      streak?: number;
      estimatedElo?: number;
      preferredLanguage?: ChessLanguage;
      lastActiveDate?: string | null;
    },
    context?: TransactionContext,
  ): Promise<ChessLearnerProfileRecord>;

  listMasteryForAccount(accountId: string): Promise<ChessMasteryStateRecord[]>;
  listAllMasteryStates(): Promise<ChessMasteryStateRecord[]>;
  upsertMasteryState(
    state: Omit<ChessMasteryStateRecord, 'updatedAt'>,
    context?: TransactionContext,
  ): Promise<ChessMasteryStateRecord>;

  listSessionsForAccount(accountId: string, limit?: number): Promise<ChessSessionRecord[]>;
  listAllSessions(): Promise<ChessSessionRecord[]>;
  findSessionById(sessionId: string): Promise<ChessSessionRecord | undefined>;
  createSession(
    input: {
      id?: string;
      accountId: string;
      mode: SessionMode;
      botElo: BotElo | null;
      playerColor: PlayerColor;
      skillId: string | null;
      puzzleId: string | null;
      currentFen: string;
      moveIndex?: number;
      pgnMoves?: string[];
      scratchpadText?: string;
      status: ChessSessionRecord['status'];
      language: ChessLanguage;
      currentHintLevel: HintLevel;
      parentSessionId?: string | null;
      detourSkillId?: string | null;
      latestAnnotations?: BoardAnnotations | null;
    },
    context?: TransactionContext,
  ): Promise<ChessSessionRecord>;
  updateSession(
    sessionId: string,
    patch: Partial<
      Pick<
        ChessSessionRecord,
        | 'currentFen'
        | 'moveIndex'
        | 'pgnMoves'
        | 'scratchpadText'
        | 'status'
        | 'language'
        | 'currentHintLevel'
        | 'turnCount'
        | 'latestAnnotations'
        | 'solvedAt'
      >
    >,
    context?: TransactionContext,
  ): Promise<ChessSessionRecord | undefined>;

  listTurnsForSession(sessionId: string): Promise<ChessTurnRecord[]>;
  listAllTutorMisconceptionTurns(): Promise<Array<{ accountId: string; misconceptionCode: string | null }>>;
  appendTurn(input: Omit<ChessTurnRecord, 'id' | 'createdAt'>, context?: TransactionContext): Promise<ChessTurnRecord>;

  recordGuardrailAudit(
    input: Omit<ChessGuardrailAuditRecord, 'id' | 'createdAt'>,
    context?: TransactionContext,
  ): Promise<ChessGuardrailAuditRecord>;
  listRecentGuardrailAudits(limit?: number): Promise<ChessGuardrailAuditRecord[]>;
  countTotalTurns(): Promise<number>;

  listHitlNotes(sessionId: string): Promise<ChessHitlNoteRecord[]>;
  addHitlNote(
    input: { sessionId: string; instructorAccountId: string; note: string },
    context?: TransactionContext,
  ): Promise<ChessHitlNoteRecord>;

  listBenchmarkRuns(limit?: number): Promise<ChessBenchmarkRunRecord[]>;
  saveBenchmarkRun(
    input: { createdByAccountId: string | null; mode: BenchmarkMode; report: ChessBenchmarkReport },
    context?: TransactionContext,
  ): Promise<ChessBenchmarkRunRecord>;
}
export const SOCRATIC_REPOSITORY = Symbol('SOCRATIC_REPOSITORY');
