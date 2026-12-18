import { randomUUID } from 'node:crypto';
import type {
  BenchmarkMode,
  BoardAnnotations,
  BotElo,
  ChessBenchmarkReport,
  ChessLanguage,
  CreateChessPuzzleInput,
  GoalTrack,
  HintLevel,
  PlayerColor,
  SessionMode,
  UpdateChessPuzzleInput,
} from '@pyneath/contracts';
import type { AccountIdentity, AccountRole } from '../../src/modules/identity/domain/identity';
import type { AccountProvisioning } from '../../src/modules/identity/application/account.ports';
import type { IdentityRepository } from '../../src/modules/identity/application/identity.ports';
import type { SocraticRepository } from '../../src/modules/socratic/application/socratic.ports';
import {
  validatePuzzlePositionAndMoves,
  type ChessBenchmarkRunRecord,
  type ChessGuardrailAuditRecord,
  type ChessHitlNoteRecord,
  type ChessLearnerProfileRecord,
  type ChessMasteryStateRecord,
  type ChessMisconceptionRecord,
  type ChessPuzzleRecord,
  type ChessSessionRecord,
  type ChessSkillEdgeRecord,
  type ChessSkillRecord,
  type ChessTurnRecord,
} from '../../src/modules/socratic/domain/socratic.types';
import {
  SEED_EDGES,
  SEED_MISCONCEPTIONS,
  SEED_PUZZLES,
  SEED_SKILLS,
} from '../../src/modules/socratic/infrastructure/socratic.catalog';
import type { TransactionContext } from '../../src/shared/kernel/unit-of-work';

type StoredAccount = { id: string; email: string; passwordHash: string; role: AccountRole; createdAt: Date };
type StoredSession = { tokenHash: string; accountId: string | null; csrfToken: string; expiresAt: Date };

export class MemoryIdentityAndProvisioning implements IdentityRepository, AccountProvisioning {
  accounts: StoredAccount[] = [];
  sessions = new Map<string, StoredSession>();

  async findAccount(email: string) {
    return this.accounts.find(a => a.email === email);
  }
  async createAccount(email: string, passwordHash: string, role: AccountRole = 'student') {
    if (await this.findAccount(email)) return undefined;
    const acc: StoredAccount = { id: randomUUID(), email, passwordHash, role, createdAt: new Date() };
    this.accounts.push(acc);
    return acc;
  }
  async findSession(hash: string) {
    const sess = this.sessions.get(hash);
    if (!sess || sess.expiresAt <= new Date()) return undefined;
    const owner = this.accounts.find(a => a.id === sess.accountId);
    return {
      session: sess,
      account: owner ? { id: owner.id, email: owner.email, role: owner.role } : null,
    };
  }
  async rotateSession(oldHash: string | undefined, value: StoredSession) {
    if (oldHash) this.sessions.delete(oldHash);
    this.sessions.set(value.tokenHash, value);
  }
  async revoke(hash: string) {
    this.sessions.delete(hash);
  }
  async deleteAccount(accountId: string) {
    this.accounts = this.accounts.filter(a => a.id !== accountId);
  }

  async ensureAccount(input: { email: string; role: AccountRole; passwordHash?: string }): Promise<AccountIdentity> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.findAccount(email);
    if (existing) return { id: existing.id, email: existing.email, role: existing.role };
    const created = await this.createAccount(email, input.passwordHash ?? 'demo-hash', input.role);
    return { id: created!.id, email: created!.email, role: created!.role };
  }
  async listAccountsByIds(ids: string[]): Promise<AccountIdentity[]> {
    const set = new Set(ids);
    return this.accounts.filter(a => set.has(a.id)).map(a => ({ id: a.id, email: a.email, role: a.role }));
  }
  async listAccountsByRole(role: AccountRole): Promise<AccountIdentity[]> {
    return this.accounts.filter(a => a.role === role).map(a => ({ id: a.id, email: a.email, role: a.role }));
  }
}

export class MemorySocraticRepository implements SocraticRepository {
  skills: ChessSkillRecord[] = SEED_SKILLS.map(s => ({ ...s, createdAt: new Date() }));
  edges: ChessSkillEdgeRecord[] = SEED_EDGES.map(e => ({ ...e }));
  misconceptions: ChessMisconceptionRecord[] = SEED_MISCONCEPTIONS.map(m => ({ ...m }));
  puzzles: ChessPuzzleRecord[] = SEED_PUZZLES.map(p => {
    const checked = validatePuzzlePositionAndMoves(p.fen, p.solutionMovesUci)!;
    return {
      ...p,
      solutionSan: checked.solutionSan,
      isCustom: false,
      createdByAccountId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });
  learnerProfiles: ChessLearnerProfileRecord[] = [];
  masteryStates: ChessMasteryStateRecord[] = [];
  sessions: ChessSessionRecord[] = [];
  turns: ChessTurnRecord[] = [];
  audits: ChessGuardrailAuditRecord[] = [];
  notes: ChessHitlNoteRecord[] = [];
  benchmarks: ChessBenchmarkRunRecord[] = [];

  async listSkills() {
    return this.skills;
  }
  async listSkillEdges() {
    return this.edges;
  }
  async listMisconceptions() {
    return this.misconceptions;
  }
  async listPuzzles(includeCustomForAccountId?: string) {
    return this.puzzles.filter(
      p => !p.isCustom || (includeCustomForAccountId !== undefined && p.createdByAccountId === includeCustomForAccountId),
    );
  }
  async findPuzzleById(puzzleId: string) {
    return this.puzzles.find(p => p.id === puzzleId);
  }
  async findFoundationalPuzzleForSkill(skillId: string) {
    const matching = this.puzzles.filter(p => p.skillId === skillId && !p.isCustom);
    return matching.find(p => p.difficulty === 'foundational') ?? matching[0];
  }
  async createPuzzle(
    input: CreateChessPuzzleInput & {
      sideToMove: PlayerColor;
      solutionSan: string[];
      isCustom: boolean;
      createdByAccountId: string | null;
    },
    _context?: TransactionContext,
  ) {
    const now = new Date();
    const id = `puzzle_${randomUUID().slice(0, 8)}`;
    const record: ChessPuzzleRecord = {
      id,
      slug: input.slug ?? `${input.skillId}-${id}`,
      skillId: input.skillId,
      difficulty: input.difficulty ?? 'intermediate',
      titleVi: input.titleVi,
      titleEn: input.titleEn,
      promptVi: input.promptVi,
      promptEn: input.promptEn,
      fen: input.fen,
      sideToMove: input.sideToMove,
      solutionMovesUci: [...input.solutionMovesUci],
      solutionSan: [...input.solutionSan],
      tacticalMotifNotes: input.tacticalMotifNotes ?? '',
      isCustom: input.isCustom,
      createdByAccountId: input.createdByAccountId,
      createdAt: now,
      updatedAt: now,
    };
    this.puzzles.push(record);
    return record;
  }
  async updatePuzzle(
    puzzleId: string,
    input: UpdateChessPuzzleInput & { sideToMove?: PlayerColor; solutionSan?: string[] },
  ) {
    const target = this.puzzles.find(p => p.id === puzzleId);
    if (!target) return undefined;
    Object.assign(target, input, { updatedAt: new Date() });
    return target;
  }
  async deletePuzzle(puzzleId: string) {
    const idx = this.puzzles.findIndex(p => p.id === puzzleId);
    if (idx === -1) return false;
    this.puzzles.splice(idx, 1);
    return true;
  }
  async findLearnerProfile(accountId: string) {
    return this.learnerProfiles.find(p => p.accountId === accountId);
  }
  async upsertLearnerProfile(profile: {
    accountId: string;
    onboardingCompleted?: boolean;
    goalTrack?: GoalTrack;
    dailyGoalPuzzles?: number;
    streak?: number;
    estimatedElo?: number;
    preferredLanguage?: ChessLanguage;
    lastActiveDate?: string | null;
  }) {
    const existing = await this.findLearnerProfile(profile.accountId);
    const next: ChessLearnerProfileRecord = {
      accountId: profile.accountId,
      onboardingCompleted: profile.onboardingCompleted ?? existing?.onboardingCompleted ?? false,
      goalTrack: profile.goalTrack ?? existing?.goalTrack ?? 'tactical_vision',
      dailyGoalPuzzles: profile.dailyGoalPuzzles ?? existing?.dailyGoalPuzzles ?? 5,
      streak: profile.streak ?? existing?.streak ?? 0,
      estimatedElo: profile.estimatedElo ?? existing?.estimatedElo ?? 800,
      preferredLanguage: profile.preferredLanguage ?? existing?.preferredLanguage ?? 'vi',
      lastActiveDate: profile.lastActiveDate !== undefined ? profile.lastActiveDate : (existing?.lastActiveDate ?? null),
      updatedAt: new Date(),
    };
    if (existing) {
      Object.assign(existing, next);
      return existing;
    }
    this.learnerProfiles.push(next);
    return next;
  }
  async listMasteryForAccount(accountId: string) {
    return this.masteryStates.filter(m => m.accountId === accountId);
  }
  async listAllMasteryStates() {
    return this.masteryStates;
  }
  async upsertMasteryState(state: Omit<ChessMasteryStateRecord, 'updatedAt'>) {
    const existing = this.masteryStates.find(
      m => m.accountId === state.accountId && m.skillId === state.skillId,
    );
    const next: ChessMasteryStateRecord = { ...state, updatedAt: new Date() };
    if (existing) {
      Object.assign(existing, next);
      return existing;
    }
    this.masteryStates.push(next);
    return next;
  }
  async listSessionsForAccount(accountId: string, limit = 30) {
    return this.sessions.filter(s => s.accountId === accountId).slice(0, limit);
  }
  async listAllSessions() {
    return this.sessions;
  }
  async findSessionById(sessionId: string) {
    return this.sessions.find(s => s.id === sessionId);
  }
  async createSession(input: {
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
  }) {
    const now = new Date();
    const record: ChessSessionRecord = {
      id: input.id ?? randomUUID(),
      accountId: input.accountId,
      mode: input.mode,
      botElo: input.botElo,
      playerColor: input.playerColor,
      skillId: input.skillId,
      puzzleId: input.puzzleId,
      currentFen: input.currentFen,
      moveIndex: input.moveIndex ?? 0,
      pgnMoves: input.pgnMoves ?? [],
      scratchpadText: input.scratchpadText ?? '',
      status: input.status,
      language: input.language,
      currentHintLevel: input.currentHintLevel,
      parentSessionId: input.parentSessionId ?? null,
      detourSkillId: input.detourSkillId ?? null,
      turnCount: 0,
      latestAnnotations: input.latestAnnotations ?? null,
      solvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.unshift(record);
    return record;
  }
  async updateSession(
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
  ) {
    const target = this.sessions.find(s => s.id === sessionId);
    if (!target) return undefined;
    Object.assign(target, patch, { updatedAt: new Date() });
    return target;
  }
  async listTurnsForSession(sessionId: string) {
    return this.turns.filter(t => t.sessionId === sessionId).sort((a, b) => a.turnIndex - b.turnIndex);
  }
  async listAllTutorMisconceptionTurns() {
    return this.turns
      .filter(t => t.role === 'tutor' && t.misconceptionCode !== null)
      .map(t => ({
        accountId: this.sessions.find(s => s.id === t.sessionId)?.accountId ?? '',
        misconceptionCode: t.misconceptionCode,
      }));
  }
  async appendTurn(input: Omit<ChessTurnRecord, 'id' | 'createdAt'>) {
    const record: ChessTurnRecord = {
      ...input,
      id: randomUUID(),
      createdAt: new Date(),
    };
    this.turns.push(record);
    return record;
  }
  async recordGuardrailAudit(input: Omit<ChessGuardrailAuditRecord, 'id' | 'createdAt'>) {
    const record: ChessGuardrailAuditRecord = {
      ...input,
      id: randomUUID(),
      createdAt: new Date(),
    };
    this.audits.unshift(record);
    return record;
  }
  async listRecentGuardrailAudits(limit = 50) {
    return this.audits.slice(0, limit);
  }
  async countTotalTurns() {
    return this.turns.length;
  }
  async listHitlNotes(sessionId: string) {
    return this.notes.filter(n => n.sessionId === sessionId);
  }
  async addHitlNote(input: { sessionId: string; instructorAccountId: string; note: string }) {
    const record: ChessHitlNoteRecord = {
      id: randomUUID(),
      sessionId: input.sessionId,
      instructorAccountId: input.instructorAccountId,
      note: input.note,
      createdAt: new Date(),
    };
    this.notes.unshift(record);
    return record;
  }
  async listBenchmarkRuns(limit = 20) {
    return this.benchmarks.slice(0, limit);
  }
  async saveBenchmarkRun(input: { createdByAccountId: string | null; mode: BenchmarkMode; report: ChessBenchmarkReport }) {
    const record: ChessBenchmarkRunRecord = {
      id: randomUUID(),
      createdByAccountId: input.createdByAccountId,
      mode: input.mode,
      report: input.report,
      createdAt: new Date(),
    };
    this.benchmarks.unshift(record);
    return record;
  }
}

export class MemoryUnitOfWork {
  reader() {
    return {};
  }
  async run<T>(work: (context: TransactionContext) => Promise<T>): Promise<T> {
    return work({} as TransactionContext);
  }
}
