import { randomUUID } from 'node:crypto';
import type {
  BenchmarkMode,
  BenchmarkReport,
  CreateProblemInput,
  HintLevel,
  SocraticLanguage,
  UpdateProblemInput,
} from '@pyneath/contracts';
import type { AccountIdentity, AccountRole } from '../../src/modules/identity/domain/identity';
import type { AccountProvisioning } from '../../src/modules/identity/application/account.ports';
import type { IdentityRepository } from '../../src/modules/identity/application/identity.ports';
import type { SocraticRepository } from '../../src/modules/socratic/application/socratic.ports';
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
} from '../../src/modules/socratic/domain/socratic.types';
import {
  SEED_CONCEPTS,
  SEED_EDGES,
  SEED_MISCONCEPTIONS,
  SEED_PROBLEMS,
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
  concepts: SocraticConceptRecord[] = SEED_CONCEPTS.map(c => ({ ...c, createdAt: new Date() }));
  edges: SocraticConceptEdgeRecord[] = SEED_EDGES.map(e => ({ ...e }));
  misconceptions: SocraticMisconceptionRecord[] = SEED_MISCONCEPTIONS.map(m => ({ ...m }));
  problems: SocraticProblemRecord[] = SEED_PROBLEMS.map(p => ({
    ...p,
    isCustom: false,
    createdByAccountId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  masteryStates: SocraticMasteryStateRecord[] = [];
  sessions: SocraticSessionRecord[] = [];
  turns: SocraticTurnRecord[] = [];
  audits: SocraticGuardrailAuditRecord[] = [];
  notes: SocraticHitlNoteRecord[] = [];
  benchmarks: SocraticBenchmarkRunRecord[] = [];

  async listConcepts() {
    return this.concepts;
  }
  async listConceptEdges() {
    return this.edges;
  }
  async listMisconceptions() {
    return this.misconceptions;
  }
  async listProblems(includeCustomForAccountId?: string) {
    return this.problems.filter(
      p => !p.isCustom || (includeCustomForAccountId !== undefined && p.createdByAccountId === includeCustomForAccountId),
    );
  }
  async findProblemById(problemId: string) {
    return this.problems.find(p => p.id === problemId);
  }
  async findFoundationalProblemForConcept(conceptId: string) {
    const matching = this.problems.filter(p => p.conceptId === conceptId && !p.isCustom);
    return matching.find(p => p.difficulty === 'foundational') ?? matching[0];
  }
  async createProblem(
    input: CreateProblemInput & { isCustom: boolean; createdByAccountId: string | null },
    _context?: TransactionContext,
  ) {
    const now = new Date();
    const id = `prob_${randomUUID().slice(0, 8)}`;
    const record: SocraticProblemRecord = {
      id,
      slug: input.slug ?? `${input.conceptId}-${id}`,
      conceptId: input.conceptId,
      difficulty: input.difficulty ?? 'intermediate',
      titleVi: input.titleVi,
      titleEn: input.titleEn,
      promptVi: input.promptVi,
      promptEn: input.promptEn,
      canonicalAnswer: input.canonicalAnswer,
      solutionSteps: [...input.solutionSteps],
      isCustom: input.isCustom,
      createdByAccountId: input.createdByAccountId,
      createdAt: now,
      updatedAt: now,
    };
    this.problems.push(record);
    return record;
  }
  async updateProblem(problemId: string, input: UpdateProblemInput) {
    const target = this.problems.find(p => p.id === problemId);
    if (!target) return undefined;
    Object.assign(target, input, { updatedAt: new Date() });
    return target;
  }
  async deleteProblem(problemId: string) {
    const idx = this.problems.findIndex(p => p.id === problemId);
    if (idx === -1) return false;
    this.problems.splice(idx, 1);
    return true;
  }
  async listMasteryForAccount(accountId: string) {
    return this.masteryStates.filter(m => m.accountId === accountId);
  }
  async listAllMasteryStates() {
    return this.masteryStates;
  }
  async upsertMasteryState(state: Omit<SocraticMasteryStateRecord, 'updatedAt'>) {
    const existing = this.masteryStates.find(
      m => m.accountId === state.accountId && m.conceptId === state.conceptId,
    );
    const next: SocraticMasteryStateRecord = { ...state, updatedAt: new Date() };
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
    problemId: string;
    status: SocraticSessionRecord['status'];
    language: SocraticLanguage;
    currentHintLevel: HintLevel;
    parentSessionId?: string | null;
    detourConceptId?: string | null;
  }) {
    const now = new Date();
    const record: SocraticSessionRecord = {
      id: input.id ?? randomUUID(),
      accountId: input.accountId,
      problemId: input.problemId,
      status: input.status,
      language: input.language,
      currentHintLevel: input.currentHintLevel,
      parentSessionId: input.parentSessionId ?? null,
      detourConceptId: input.detourConceptId ?? null,
      turnCount: 0,
      solvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.unshift(record);
    return record;
  }
  async updateSession(
    sessionId: string,
    patch: Partial<Pick<SocraticSessionRecord, 'status' | 'language' | 'currentHintLevel' | 'turnCount' | 'solvedAt'>>,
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
  async appendTurn(input: Omit<SocraticTurnRecord, 'id' | 'createdAt'>) {
    const record: SocraticTurnRecord = {
      ...input,
      id: randomUUID(),
      createdAt: new Date(),
    };
    this.turns.push(record);
    return record;
  }
  async recordGuardrailAudit(input: Omit<SocraticGuardrailAuditRecord, 'id' | 'createdAt'>) {
    const record: SocraticGuardrailAuditRecord = {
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
    const record: SocraticHitlNoteRecord = {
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
  async saveBenchmarkRun(input: { createdByAccountId: string | null; mode: BenchmarkMode; report: BenchmarkReport }) {
    const record: SocraticBenchmarkRunRecord = {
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
