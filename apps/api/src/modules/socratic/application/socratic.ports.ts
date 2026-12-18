import type {
  AgentPipelineTraceStep,
  BenchmarkMode,
  BenchmarkReport,
  BktMathTrace,
  CreateProblemInput,
  GuardrailAudit,
  HintLevel,
  SocraticLanguage,
  SocraticSessionView,
  SocraticStreamEvent,
  UpdateProblemInput,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type {
  SocraticBenchmarkRunRecord,
  SocraticConceptEdgeRecord,
  SocraticConceptRecord,
  SocraticGuardrailAuditRecord,
  SocraticHitlNoteRecord,
  SocraticMasteryStateRecord,
  SocraticMisconceptionRecord,
  SocraticProblemRecord,
  SocraticSessionRecord,
  SocraticTurnRecord,
} from '../domain/socratic.types';

export interface SocraticPrivacyAccess {
  listSessionsForAccount(accountId: string): Promise<SocraticSessionView[]>;
}
export const SOCRATIC_PRIVACY_ACCESS = Symbol('SOCRATIC_PRIVACY_ACCESS');

export interface AgentTurnRequest {
  sessionId: string;
  problemId: string;
  conceptId: string;
  conceptTitle: string;
  problemPrompt: string;
  canonicalAnswer: string;
  solutionSteps: string[];
  studentMessage: string;
  language: SocraticLanguage;
  currentHintLevel: HintLevel;
  requestedHintLevel?: HintLevel;
  turnCount: number;
  activeMastery: Record<string, number>;
  history: Array<{ role: 'student' | 'tutor' | 'system'; content: string }>;
}

export interface AgentTurnResult {
  tutorMessage: string;
  hintLevel: HintLevel;
  misconceptionCode: string | null;
  misconceptionTitle: string | null;
  bktTrace: BktMathTrace | null;
  guardrailAudit: GuardrailAudit;
  agentPipelineTrace: AgentPipelineTraceStep[];
  detourSuggestedConceptId: string | null;
  isSolved: boolean;
}

export interface AgentAnalyzeProblemResult {
  conceptId: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  titleVi: string;
  titleEn: string;
  promptVi: string;
  promptEn: string;
  canonicalAnswer: string;
  solutionSteps: string[];
}

export interface SocraticAgentClient {
  getKgStatus(): Promise<{ backend: 'neo4j' | 'memory_fallback' }>;
  analyzeProblem(prompt: string, language: SocraticLanguage): Promise<AgentAnalyzeProblemResult>;
  runTurn(input: AgentTurnRequest): Promise<AgentTurnResult>;
  streamTurn(input: AgentTurnRequest, onEvent: (event: SocraticStreamEvent) => void | Promise<void>): Promise<AgentTurnResult>;
  runBenchmarks(mode: BenchmarkMode, maxItems?: number): Promise<BenchmarkReport>;
}
export const SOCRATIC_AGENT_CLIENT = Symbol('SOCRATIC_AGENT_CLIENT');

export interface SocraticRealtimeEvents {
  emitSessionUpdated(session: SocraticSessionView): void;
  emitMasteryUpdated(accountId: string, activeMastery: Record<string, number>): void;
}
export const SOCRATIC_REALTIME_EVENTS = Symbol('SOCRATIC_REALTIME_EVENTS');

export interface SocraticRepository {
  listConcepts(): Promise<SocraticConceptRecord[]>;
  listConceptEdges(): Promise<SocraticConceptEdgeRecord[]>;
  listMisconceptions(): Promise<SocraticMisconceptionRecord[]>;
  listProblems(includeCustomForAccountId?: string): Promise<SocraticProblemRecord[]>;
  findProblemById(problemId: string): Promise<SocraticProblemRecord | undefined>;
  findFoundationalProblemForConcept(conceptId: string): Promise<SocraticProblemRecord | undefined>;
  createProblem(input: CreateProblemInput & { isCustom: boolean; createdByAccountId: string | null }, context?: TransactionContext): Promise<SocraticProblemRecord>;
  updateProblem(problemId: string, input: UpdateProblemInput, context?: TransactionContext): Promise<SocraticProblemRecord | undefined>;
  deleteProblem(problemId: string, context?: TransactionContext): Promise<boolean>;

  listMasteryForAccount(accountId: string): Promise<SocraticMasteryStateRecord[]>;
  listAllMasteryStates(): Promise<SocraticMasteryStateRecord[]>;
  upsertMasteryState(state: Omit<SocraticMasteryStateRecord, 'updatedAt'>, context?: TransactionContext): Promise<SocraticMasteryStateRecord>;

  listSessionsForAccount(accountId: string, limit?: number): Promise<SocraticSessionRecord[]>;
  listAllSessions(): Promise<SocraticSessionRecord[]>;
  findSessionById(sessionId: string): Promise<SocraticSessionRecord | undefined>;
  createSession(input: {
    id?: string;
    accountId: string;
    problemId: string;
    status: SocraticSessionRecord['status'];
    language: SocraticLanguage;
    currentHintLevel: HintLevel;
    parentSessionId?: string | null;
    detourConceptId?: string | null;
  }, context?: TransactionContext): Promise<SocraticSessionRecord>;
  updateSession(sessionId: string, patch: Partial<Pick<SocraticSessionRecord, 'status' | 'language' | 'currentHintLevel' | 'turnCount' | 'solvedAt'>>, context?: TransactionContext): Promise<SocraticSessionRecord | undefined>;

  listTurnsForSession(sessionId: string): Promise<SocraticTurnRecord[]>;
  listAllTutorMisconceptionTurns(): Promise<Array<{ accountId: string; misconceptionCode: string | null }>>;
  appendTurn(input: Omit<SocraticTurnRecord, 'id' | 'createdAt'>, context?: TransactionContext): Promise<SocraticTurnRecord>;

  recordGuardrailAudit(input: Omit<SocraticGuardrailAuditRecord, 'id' | 'createdAt'>, context?: TransactionContext): Promise<SocraticGuardrailAuditRecord>;
  listRecentGuardrailAudits(limit?: number): Promise<SocraticGuardrailAuditRecord[]>;
  countTotalTurns(): Promise<number>;

  listHitlNotes(sessionId: string): Promise<SocraticHitlNoteRecord[]>;
  addHitlNote(input: { sessionId: string; instructorAccountId: string; note: string }, context?: TransactionContext): Promise<SocraticHitlNoteRecord>;

  listBenchmarkRuns(limit?: number): Promise<SocraticBenchmarkRunRecord[]>;
  saveBenchmarkRun(input: { createdByAccountId: string | null; mode: BenchmarkMode; report: BenchmarkReport }, context?: TransactionContext): Promise<SocraticBenchmarkRunRecord>;
}
export const SOCRATIC_REPOSITORY = Symbol('SOCRATIC_REPOSITORY');
