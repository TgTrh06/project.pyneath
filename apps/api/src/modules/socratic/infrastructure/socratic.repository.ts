import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, isNotNull, or } from 'drizzle-orm';
import type {
  BenchmarkMode,
  BenchmarkReport,
  CreateProblemInput,
  HintLevel,
  ProblemDifficulty,
  SessionStatus,
  SocraticLanguage,
  UpdateProblemInput,
} from '@pyneath/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { SocraticRepository } from '../application/socratic.ports';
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
import {
  socraticBenchmarkRuns,
  socraticConceptEdges,
  socraticConcepts,
  socraticGuardrailAudits,
  socraticHitlNotes,
  socraticMasteryStates,
  socraticMisconceptions,
  socraticProblems,
  socraticSessions,
  socraticTurns,
} from './socratic.schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalizeLanguage = (raw?: string | null): SocraticLanguage => (raw === 'en' ? 'en' : 'vi');
const normalizeDifficulty = (raw?: string | null): ProblemDifficulty =>
  raw === 'foundational' || raw === 'advanced' ? raw : 'intermediate';
const normalizeSessionStatus = (raw?: string | null): SessionStatus =>
  raw === 'solved' || raw === 'detour_active' || raw === 'archived' ? raw : 'active';
const normalizeHintLevel = (raw?: number | null): HintLevel =>
  raw === 2 || raw === 3 || raw === 4 ? raw : 1;

function mapProblemRow(row: typeof socraticProblems.$inferSelect): SocraticProblemRecord {
  return {
    id: row.id,
    slug: row.slug,
    conceptId: row.conceptId,
    difficulty: normalizeDifficulty(row.difficulty),
    titleVi: row.titleVi,
    titleEn: row.titleEn,
    promptVi: row.promptVi,
    promptEn: row.promptEn,
    canonicalAnswer: row.canonicalAnswer,
    solutionSteps: Array.isArray(row.solutionStepsJson) ? row.solutionStepsJson : [],
    isCustom: row.isCustom,
    createdByAccountId: row.createdByAccountId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapSessionRow(row: typeof socraticSessions.$inferSelect): SocraticSessionRecord {
  return {
    id: row.id,
    accountId: row.accountId,
    problemId: row.problemId,
    status: normalizeSessionStatus(row.status),
    language: normalizeLanguage(row.language),
    currentHintLevel: normalizeHintLevel(row.currentHintLevel),
    parentSessionId: row.parentSessionId ?? null,
    detourConceptId: row.detourConceptId ?? null,
    turnCount: row.turnCount,
    solvedAt: row.solvedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapTurnRow(row: typeof socraticTurns.$inferSelect): SocraticTurnRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    turnIndex: row.turnIndex,
    role: row.role === 'tutor' || row.role === 'system' ? row.role : 'student',
    content: row.content,
    language: normalizeLanguage(row.language),
    hintLevel: row.hintLevel == null ? null : normalizeHintLevel(row.hintLevel),
    misconceptionCode: row.misconceptionCode ?? null,
    bktTrace: row.bktTraceJson ?? null,
    guardrailAudit: row.guardrailAuditJson ?? null,
    agentPipelineTrace: Array.isArray(row.agentTraceJson) ? row.agentTraceJson : [],
    detourTriggered: row.detourTriggered,
    isSolved: row.isSolved,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class DrizzleSocraticRepository implements SocraticRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async listConcepts(): Promise<SocraticConceptRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticConcepts)
      .orderBy(asc(socraticConcepts.tier), asc(socraticConcepts.code));
    return rows.map(row => ({
      id: row.id,
      code: row.code,
      tier: row.tier,
      titleVi: row.titleVi,
      titleEn: row.titleEn,
      descriptionVi: row.descriptionVi,
      descriptionEn: row.descriptionEn,
      bktParams: row.bktParamsJson,
      createdAt: row.createdAt,
    }));
  }

  async listConceptEdges(): Promise<SocraticConceptEdgeRecord[]> {
    const rows = await this.transactions.reader().select().from(socraticConceptEdges);
    return rows.map(row => ({
      fromConceptId: row.fromConceptId,
      toConceptId: row.toConceptId,
      relation: 'PREREQUISITE_OF',
      weight: row.weight,
    }));
  }

  async listMisconceptions(): Promise<SocraticMisconceptionRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticMisconceptions)
      .orderBy(asc(socraticMisconceptions.code));
    return rows.map(row => ({
      code: row.code,
      domain: row.domain,
      titleVi: row.titleVi,
      titleEn: row.titleEn,
      remediationPromptVi: row.remediationPromptVi,
      remediationPromptEn: row.remediationPromptEn,
      severity: row.severity === 'low' || row.severity === 'high' ? row.severity : 'medium',
    }));
  }

  async listProblems(includeCustomForAccountId?: string): Promise<SocraticProblemRecord[]> {
    const condition = includeCustomForAccountId
      ? or(eq(socraticProblems.isCustom, false), eq(socraticProblems.createdByAccountId, includeCustomForAccountId))
      : eq(socraticProblems.isCustom, false);
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticProblems)
      .where(condition)
      .orderBy(asc(socraticProblems.createdAt), asc(socraticProblems.id));
    return rows.map(mapProblemRow);
  }

  async findProblemById(problemId: string): Promise<SocraticProblemRecord | undefined> {
    const row = (
      await this.transactions.reader().select().from(socraticProblems).where(eq(socraticProblems.id, problemId))
    )[0];
    return row ? mapProblemRow(row) : undefined;
  }

  async findFoundationalProblemForConcept(conceptId: string): Promise<SocraticProblemRecord | undefined> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticProblems)
      .where(and(eq(socraticProblems.conceptId, conceptId), eq(socraticProblems.isCustom, false)))
      .orderBy(asc(socraticProblems.createdAt), asc(socraticProblems.id));
    if (rows.length === 0) return undefined;
    const foundational = rows.find(r => r.difficulty === 'foundational');
    return mapProblemRow(foundational ?? rows[0]!);
  }

  async createProblem(
    input: CreateProblemInput & { isCustom: boolean; createdByAccountId: string | null },
    context?: TransactionContext,
  ): Promise<SocraticProblemRecord> {
    const id = `prob_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const slug = (input.slug ?? `${input.conceptId}-${id.slice(-6)}`).toLowerCase();
    const now = new Date();
    try {
      const [row] = await this.transactions
        .reader(context)
        .insert(socraticProblems)
        .values({
          id,
          slug,
          conceptId: input.conceptId,
          difficulty: input.difficulty ?? 'intermediate',
          titleVi: input.titleVi,
          titleEn: input.titleEn,
          promptVi: input.promptVi,
          promptEn: input.promptEn,
          canonicalAnswer: input.canonicalAnswer,
          solutionStepsJson: input.solutionSteps,
          isCustom: input.isCustom,
          createdByAccountId: input.createdByAccountId,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapProblemRow(row!);
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new BusinessError('STATE_CONFLICT');
      }
      throw error;
    }
  }

  async updateProblem(
    problemId: string,
    input: UpdateProblemInput,
    context?: TransactionContext,
  ): Promise<SocraticProblemRecord | undefined> {
    const patch: Partial<typeof socraticProblems.$inferInsert> = { updatedAt: new Date() };
    if (input.slug !== undefined) patch.slug = input.slug;
    if (input.conceptId !== undefined) patch.conceptId = input.conceptId;
    if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
    if (input.titleVi !== undefined) patch.titleVi = input.titleVi;
    if (input.titleEn !== undefined) patch.titleEn = input.titleEn;
    if (input.promptVi !== undefined) patch.promptVi = input.promptVi;
    if (input.promptEn !== undefined) patch.promptEn = input.promptEn;
    if (input.canonicalAnswer !== undefined) patch.canonicalAnswer = input.canonicalAnswer;
    if (input.solutionSteps !== undefined) patch.solutionStepsJson = input.solutionSteps;

    try {
      const [row] = await this.transactions
        .reader(context)
        .update(socraticProblems)
        .set(patch)
        .where(eq(socraticProblems.id, problemId))
        .returning();
      return row ? mapProblemRow(row) : undefined;
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new BusinessError('STATE_CONFLICT');
      }
      throw error;
    }
  }

  async deleteProblem(problemId: string, context?: TransactionContext): Promise<boolean> {
    const rows = await this.transactions
      .reader(context)
      .delete(socraticProblems)
      .where(eq(socraticProblems.id, problemId))
      .returning({ id: socraticProblems.id });
    return rows.length > 0;
  }

  async listMasteryForAccount(accountId: string): Promise<SocraticMasteryStateRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticMasteryStates)
      .where(eq(socraticMasteryStates.accountId, accountId));
    return rows.map(row => ({
      accountId: row.accountId,
      conceptId: row.conceptId,
      pMastery: row.pMastery,
      attemptsCount: row.attemptsCount,
      lastMisconceptionCode: row.lastMisconceptionCode ?? null,
      updatedAt: row.updatedAt,
    }));
  }

  async listAllMasteryStates(): Promise<SocraticMasteryStateRecord[]> {
    const rows = await this.transactions.reader().select().from(socraticMasteryStates);
    return rows.map(row => ({
      accountId: row.accountId,
      conceptId: row.conceptId,
      pMastery: row.pMastery,
      attemptsCount: row.attemptsCount,
      lastMisconceptionCode: row.lastMisconceptionCode ?? null,
      updatedAt: row.updatedAt,
    }));
  }

  async upsertMasteryState(
    state: Omit<SocraticMasteryStateRecord, 'updatedAt'>,
    context?: TransactionContext,
  ): Promise<SocraticMasteryStateRecord> {
    const now = new Date();
    const [row] = await this.transactions
      .reader(context)
      .insert(socraticMasteryStates)
      .values({
        accountId: state.accountId,
        conceptId: state.conceptId,
        pMastery: state.pMastery,
        attemptsCount: state.attemptsCount,
        lastMisconceptionCode: state.lastMisconceptionCode,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [socraticMasteryStates.accountId, socraticMasteryStates.conceptId],
        set: {
          pMastery: state.pMastery,
          attemptsCount: state.attemptsCount,
          lastMisconceptionCode: state.lastMisconceptionCode,
          updatedAt: now,
        },
      })
      .returning();
    return {
      accountId: row!.accountId,
      conceptId: row!.conceptId,
      pMastery: row!.pMastery,
      attemptsCount: row!.attemptsCount,
      lastMisconceptionCode: row!.lastMisconceptionCode ?? null,
      updatedAt: row!.updatedAt,
    };
  }

  async listSessionsForAccount(accountId: string, limit = 30): Promise<SocraticSessionRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticSessions)
      .where(eq(socraticSessions.accountId, accountId))
      .orderBy(desc(socraticSessions.updatedAt))
      .limit(limit);
    return rows.map(mapSessionRow);
  }

  async listAllSessions(): Promise<SocraticSessionRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticSessions)
      .orderBy(desc(socraticSessions.updatedAt));
    return rows.map(mapSessionRow);
  }

  async findSessionById(sessionId: string): Promise<SocraticSessionRecord | undefined> {
    if (!UUID_RE.test(sessionId)) return undefined;
    const row = (
      await this.transactions.reader().select().from(socraticSessions).where(eq(socraticSessions.id, sessionId))
    )[0];
    return row ? mapSessionRow(row) : undefined;
  }

  async createSession(
    input: {
      id?: string;
      accountId: string;
      problemId: string;
      status: SocraticSessionRecord['status'];
      language: SocraticLanguage;
      currentHintLevel: HintLevel;
      parentSessionId?: string | null;
      detourConceptId?: string | null;
    },
    context?: TransactionContext,
  ): Promise<SocraticSessionRecord> {
    const now = new Date();
    const [row] = await this.transactions
      .reader(context)
      .insert(socraticSessions)
      .values({
        ...(input.id ? { id: input.id } : {}),
        accountId: input.accountId,
        problemId: input.problemId,
        status: input.status,
        language: input.language,
        currentHintLevel: input.currentHintLevel,
        parentSessionId: input.parentSessionId ?? null,
        detourConceptId: input.detourConceptId ?? null,
        turnCount: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapSessionRow(row!);
  }

  async updateSession(
    sessionId: string,
    patch: Partial<Pick<SocraticSessionRecord, 'status' | 'language' | 'currentHintLevel' | 'turnCount' | 'solvedAt'>>,
    context?: TransactionContext,
  ): Promise<SocraticSessionRecord | undefined> {
    const [row] = await this.transactions
      .reader(context)
      .update(socraticSessions)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(socraticSessions.id, sessionId))
      .returning();
    return row ? mapSessionRow(row) : undefined;
  }

  async listTurnsForSession(sessionId: string): Promise<SocraticTurnRecord[]> {
    if (!UUID_RE.test(sessionId)) return [];
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticTurns)
      .where(eq(socraticTurns.sessionId, sessionId))
      .orderBy(asc(socraticTurns.turnIndex), asc(socraticTurns.createdAt));
    return rows.map(mapTurnRow);
  }

  async listAllTutorMisconceptionTurns(): Promise<Array<{ accountId: string; misconceptionCode: string | null }>> {
    const rows = await this.transactions
      .reader()
      .select({
        accountId: socraticSessions.accountId,
        misconceptionCode: socraticTurns.misconceptionCode,
      })
      .from(socraticTurns)
      .innerJoin(socraticSessions, eq(socraticTurns.sessionId, socraticSessions.id))
      .where(and(eq(socraticTurns.role, 'tutor'), isNotNull(socraticTurns.misconceptionCode)));
    return rows;
  }

  async appendTurn(
    input: Omit<SocraticTurnRecord, 'id' | 'createdAt'>,
    context?: TransactionContext,
  ): Promise<SocraticTurnRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(socraticTurns)
      .values({
        sessionId: input.sessionId,
        turnIndex: input.turnIndex,
        role: input.role,
        content: input.content,
        language: input.language,
        hintLevel: input.hintLevel,
        misconceptionCode: input.misconceptionCode,
        bktTraceJson: input.bktTrace,
        guardrailAuditJson: input.guardrailAudit,
        agentTraceJson: input.agentPipelineTrace,
        detourTriggered: input.detourTriggered,
        isSolved: input.isSolved,
      })
      .returning();
    return mapTurnRow(row!);
  }

  async recordGuardrailAudit(
    input: Omit<SocraticGuardrailAuditRecord, 'id' | 'createdAt'>,
    context?: TransactionContext,
  ): Promise<SocraticGuardrailAuditRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(socraticGuardrailAudits)
      .values({
        sessionId: input.sessionId,
        accountId: input.accountId,
        studentMessage: input.studentMessage,
        status: input.status,
        injectionDetected: input.injectionDetected,
        leakDetected: input.leakDetected,
        rewriteAttempts: input.rewriteAttempts,
        detailsJson: input.details,
      })
      .returning();
    return {
      id: row!.id,
      sessionId: row!.sessionId,
      accountId: row!.accountId,
      studentMessage: row!.studentMessage,
      status: row!.status as SocraticGuardrailAuditRecord['status'],
      injectionDetected: row!.injectionDetected,
      leakDetected: row!.leakDetected,
      rewriteAttempts: row!.rewriteAttempts,
      details: row!.detailsJson ?? {},
      createdAt: row!.createdAt,
    };
  }

  async listRecentGuardrailAudits(limit = 50): Promise<SocraticGuardrailAuditRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticGuardrailAudits)
      .orderBy(desc(socraticGuardrailAudits.createdAt))
      .limit(limit);
    return rows.map(row => ({
      id: row.id,
      sessionId: row.sessionId,
      accountId: row.accountId,
      studentMessage: row.studentMessage,
      status: row.status as SocraticGuardrailAuditRecord['status'],
      injectionDetected: row.injectionDetected,
      leakDetected: row.leakDetected,
      rewriteAttempts: row.rewriteAttempts,
      details: row.detailsJson ?? {},
      createdAt: row.createdAt,
    }));
  }

  async countTotalTurns(): Promise<number> {
    const [row] = await this.transactions.reader().select({ total: count() }).from(socraticTurns);
    return Number(row?.total ?? 0);
  }

  async listHitlNotes(sessionId: string): Promise<SocraticHitlNoteRecord[]> {
    if (!UUID_RE.test(sessionId)) return [];
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticHitlNotes)
      .where(eq(socraticHitlNotes.sessionId, sessionId))
      .orderBy(desc(socraticHitlNotes.createdAt));
    return rows.map(row => ({
      id: row.id,
      sessionId: row.sessionId,
      instructorAccountId: row.instructorAccountId,
      note: row.note,
      createdAt: row.createdAt,
    }));
  }

  async addHitlNote(
    input: { sessionId: string; instructorAccountId: string; note: string },
    context?: TransactionContext,
  ): Promise<SocraticHitlNoteRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(socraticHitlNotes)
      .values({
        sessionId: input.sessionId,
        instructorAccountId: input.instructorAccountId,
        note: input.note,
      })
      .returning();
    return {
      id: row!.id,
      sessionId: row!.sessionId,
      instructorAccountId: row!.instructorAccountId,
      note: row!.note,
      createdAt: row!.createdAt,
    };
  }

  async listBenchmarkRuns(limit = 20): Promise<SocraticBenchmarkRunRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(socraticBenchmarkRuns)
      .orderBy(desc(socraticBenchmarkRuns.createdAt))
      .limit(limit);
    return rows.map(row => ({
      id: row.id,
      createdByAccountId: row.createdByAccountId ?? null,
      mode: row.mode === 'live' ? 'live' : 'offline',
      report: row.reportJson,
      createdAt: row.createdAt,
    }));
  }

  async saveBenchmarkRun(
    input: { createdByAccountId: string | null; mode: BenchmarkMode; report: BenchmarkReport },
    context?: TransactionContext,
  ): Promise<SocraticBenchmarkRunRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(socraticBenchmarkRuns)
      .values({
        createdByAccountId: input.createdByAccountId,
        mode: input.mode,
        reportJson: input.report,
      })
      .returning();
    return {
      id: row!.id,
      createdByAccountId: row!.createdByAccountId ?? null,
      mode: row!.mode === 'live' ? 'live' : 'offline',
      report: row!.reportJson,
      createdAt: row!.createdAt,
    };
  }
}
