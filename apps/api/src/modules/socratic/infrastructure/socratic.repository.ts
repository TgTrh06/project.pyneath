import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, isNotNull, or } from 'drizzle-orm';
import type {
  BenchmarkMode,
  BoardAnnotations,
  BotElo,
  ChessBenchmarkReport,
  ChessLanguage,
  CreateChessPuzzleInput,
  GoalTrack,
  HintLevel,
  MoveQuality,
  PlayerColor,
  PuzzleDifficulty,
  SessionMode,
  SessionStatus,
  UpdateChessPuzzleInput,
} from '@pyneath/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { SocraticRepository } from '../application/socratic.ports';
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
import {
  chessBenchmarkRuns,
  chessGuardrailAudits,
  chessHitlNotes,
  chessLearnerProfiles,
  chessMasteryStates,
  chessMisconceptions,
  chessPuzzles,
  chessSessions,
  chessSkillEdges,
  chessSkills,
  chessTurns,
} from './socratic.schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalizeLanguage = (raw?: string | null): ChessLanguage => (raw === 'en' ? 'en' : 'vi');
const normalizeDifficulty = (raw?: string | null): PuzzleDifficulty =>
  raw === 'foundational' || raw === 'advanced' ? raw : 'intermediate';
const normalizeSessionStatus = (raw?: string | null): SessionStatus =>
  raw === 'solved' || raw === 'detour_active' || raw === 'archived' ? raw : 'active';
const normalizeSessionMode = (raw?: string | null): SessionMode =>
  raw === 'practice_game' || raw === 'custom_fen' ? raw : 'puzzle';
const normalizeBotElo = (raw?: number | null): BotElo | null =>
  raw === 600 || raw === 1000 || raw === 1400 ? raw : null;
const normalizePlayerColor = (raw?: string | null): PlayerColor => (raw === 'b' ? 'b' : 'w');
const normalizeHintLevel = (raw?: number | null): HintLevel =>
  raw === 2 || raw === 3 || raw === 4 ? raw : 1;
const normalizeGoalTrack = (raw?: string | null): GoalTrack =>
  raw === 'beginner_safety' || raw === 'opening_principles' || raw === 'endgame_mastery'
    ? raw
    : 'tactical_vision';
const normalizeMoveQuality = (raw?: string | null): MoveQuality | null =>
  raw === 'best' || raw === 'good' || raw === 'inaccuracy' || raw === 'mistake' || raw === 'blunder'
    ? raw
    : null;
const normalizeChapterNumber = (raw: number): 1 | 2 | 3 | 4 =>
  raw === 2 || raw === 3 || raw === 4 ? raw : 1;

function mapPuzzleRow(row: typeof chessPuzzles.$inferSelect): ChessPuzzleRecord {
  return {
    id: row.id,
    slug: row.slug,
    skillId: row.skillId,
    difficulty: normalizeDifficulty(row.difficulty),
    titleVi: row.titleVi,
    titleEn: row.titleEn,
    promptVi: row.promptVi,
    promptEn: row.promptEn,
    fen: row.fen,
    sideToMove: normalizePlayerColor(row.sideToMove),
    solutionMovesUci: Array.isArray(row.solutionMovesJson) ? row.solutionMovesJson : [],
    solutionSan: Array.isArray(row.solutionSanJson) ? row.solutionSanJson : [],
    tacticalMotifNotes: row.tacticalMotifNotes ?? '',
    isCustom: row.isCustom,
    createdByAccountId: row.createdByAccountId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapLearnerProfileRow(row: typeof chessLearnerProfiles.$inferSelect): ChessLearnerProfileRecord {
  return {
    accountId: row.accountId,
    onboardingCompleted: row.onboardingCompleted,
    goalTrack: normalizeGoalTrack(row.goalTrack),
    dailyGoalPuzzles: row.dailyGoalPuzzles,
    streak: row.streak,
    estimatedElo: row.estimatedElo,
    preferredLanguage: normalizeLanguage(row.preferredLanguage),
    lastActiveDate: row.lastActiveDate ?? null,
    updatedAt: row.updatedAt,
  };
}

function mapSessionRow(row: typeof chessSessions.$inferSelect): ChessSessionRecord {
  return {
    id: row.id,
    accountId: row.accountId,
    mode: normalizeSessionMode(row.mode),
    botElo: normalizeBotElo(row.botElo),
    playerColor: normalizePlayerColor(row.playerColor),
    skillId: row.skillId ?? null,
    puzzleId: row.puzzleId ?? null,
    currentFen: row.currentFen,
    moveIndex: row.moveIndex,
    pgnMoves: Array.isArray(row.pgnMovesJson) ? row.pgnMovesJson : [],
    scratchpadText: row.scratchpadText ?? '',
    status: normalizeSessionStatus(row.status),
    language: normalizeLanguage(row.language),
    currentHintLevel: normalizeHintLevel(row.currentHintLevel),
    parentSessionId: row.parentSessionId ?? null,
    detourSkillId: row.detourSkillId ?? null,
    turnCount: row.turnCount,
    latestAnnotations: row.latestAnnotationsJson ?? null,
    solvedAt: row.solvedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapTurnRow(row: typeof chessTurns.$inferSelect): ChessTurnRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    turnIndex: row.turnIndex,
    role: row.role === 'tutor' || row.role === 'system' ? row.role : 'student',
    content: row.content,
    language: normalizeLanguage(row.language),
    hintLevel: row.hintLevel == null ? null : normalizeHintLevel(row.hintLevel),
    moveUci: row.moveUci ?? null,
    moveSan: row.moveSan ?? null,
    fenAfter: row.fenAfter ?? null,
    evalCp: row.evalCp ?? null,
    moveQuality: normalizeMoveQuality(row.moveQuality),
    misconceptionCode: row.misconceptionCode ?? null,
    boardAnnotations: row.boardAnnotationsJson ?? null,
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

  async listSkills(): Promise<ChessSkillRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessSkills)
      .orderBy(asc(chessSkills.chapterNumber), asc(chessSkills.code));
    return rows.map(row => ({
      id: row.id,
      code: row.code,
      tier: row.tier,
      chapterNumber: normalizeChapterNumber(row.chapterNumber),
      chapterTitleVi: row.chapterTitleVi,
      chapterTitleEn: row.chapterTitleEn,
      titleVi: row.titleVi,
      titleEn: row.titleEn,
      descriptionVi: row.descriptionVi,
      descriptionEn: row.descriptionEn,
      bktParams: row.bktParamsJson,
      targetMastery: row.targetMastery,
      createdAt: row.createdAt,
    }));
  }

  async listSkillEdges(): Promise<ChessSkillEdgeRecord[]> {
    const rows = await this.transactions.reader().select().from(chessSkillEdges);
    return rows.map(row => ({
      fromSkillId: row.fromSkillId,
      toSkillId: row.toSkillId,
      relation: 'PREREQUISITE_OF',
      weight: row.weight,
    }));
  }

  async listMisconceptions(): Promise<ChessMisconceptionRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessMisconceptions)
      .orderBy(asc(chessMisconceptions.code));
    return rows.map(row => ({
      code: row.code,
      skillId: row.skillId,
      titleVi: row.titleVi,
      titleEn: row.titleEn,
      remediationPromptVi: row.remediationPromptVi,
      remediationPromptEn: row.remediationPromptEn,
      severity: row.severity === 'low' || row.severity === 'high' ? row.severity : 'medium',
    }));
  }

  async listPuzzles(includeCustomForAccountId?: string): Promise<ChessPuzzleRecord[]> {
    const condition = includeCustomForAccountId
      ? or(eq(chessPuzzles.isCustom, false), eq(chessPuzzles.createdByAccountId, includeCustomForAccountId))
      : eq(chessPuzzles.isCustom, false);
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessPuzzles)
      .where(condition)
      .orderBy(asc(chessPuzzles.createdAt), asc(chessPuzzles.id));
    return rows.map(mapPuzzleRow);
  }

  async findPuzzleById(puzzleId: string): Promise<ChessPuzzleRecord | undefined> {
    const row = (
      await this.transactions.reader().select().from(chessPuzzles).where(eq(chessPuzzles.id, puzzleId))
    )[0];
    return row ? mapPuzzleRow(row) : undefined;
  }

  async findFoundationalPuzzleForSkill(skillId: string): Promise<ChessPuzzleRecord | undefined> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessPuzzles)
      .where(and(eq(chessPuzzles.skillId, skillId), eq(chessPuzzles.isCustom, false)))
      .orderBy(asc(chessPuzzles.createdAt), asc(chessPuzzles.id));
    if (rows.length === 0) return undefined;
    const foundational = rows.find(r => r.difficulty === 'foundational');
    return mapPuzzleRow(foundational ?? rows[0]!);
  }

  async createPuzzle(
    input: CreateChessPuzzleInput & {
      sideToMove: PlayerColor;
      solutionSan: string[];
      isCustom: boolean;
      createdByAccountId: string | null;
    },
    context?: TransactionContext,
  ): Promise<ChessPuzzleRecord> {
    const id = `puzzle_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const slug = (input.slug ?? `${input.skillId}-${id.slice(-6)}`).toLowerCase();
    const now = new Date();
    try {
      const [row] = await this.transactions
        .reader(context)
        .insert(chessPuzzles)
        .values({
          id,
          slug,
          skillId: input.skillId,
          difficulty: input.difficulty ?? 'intermediate',
          titleVi: input.titleVi,
          titleEn: input.titleEn,
          promptVi: input.promptVi,
          promptEn: input.promptEn,
          fen: input.fen,
          sideToMove: input.sideToMove,
          solutionMovesJson: input.solutionMovesUci,
          solutionSanJson: input.solutionSan,
          tacticalMotifNotes: input.tacticalMotifNotes ?? '',
          isCustom: input.isCustom,
          createdByAccountId: input.createdByAccountId,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return mapPuzzleRow(row!);
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new BusinessError('STATE_CONFLICT');
      }
      throw error;
    }
  }

  async updatePuzzle(
    puzzleId: string,
    input: UpdateChessPuzzleInput & { sideToMove?: PlayerColor; solutionSan?: string[] },
    context?: TransactionContext,
  ): Promise<ChessPuzzleRecord | undefined> {
    const patch: Partial<typeof chessPuzzles.$inferInsert> = { updatedAt: new Date() };
    if (input.slug !== undefined) patch.slug = input.slug;
    if (input.skillId !== undefined) patch.skillId = input.skillId;
    if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
    if (input.titleVi !== undefined) patch.titleVi = input.titleVi;
    if (input.titleEn !== undefined) patch.titleEn = input.titleEn;
    if (input.promptVi !== undefined) patch.promptVi = input.promptVi;
    if (input.promptEn !== undefined) patch.promptEn = input.promptEn;
    if (input.fen !== undefined) patch.fen = input.fen;
    if (input.sideToMove !== undefined) patch.sideToMove = input.sideToMove;
    if (input.solutionMovesUci !== undefined) patch.solutionMovesJson = input.solutionMovesUci;
    if (input.solutionSan !== undefined) patch.solutionSanJson = input.solutionSan;
    if (input.tacticalMotifNotes !== undefined) patch.tacticalMotifNotes = input.tacticalMotifNotes;

    try {
      const [row] = await this.transactions
        .reader(context)
        .update(chessPuzzles)
        .set(patch)
        .where(eq(chessPuzzles.id, puzzleId))
        .returning();
      return row ? mapPuzzleRow(row) : undefined;
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new BusinessError('STATE_CONFLICT');
      }
      throw error;
    }
  }

  async deletePuzzle(puzzleId: string, context?: TransactionContext): Promise<boolean> {
    const rows = await this.transactions
      .reader(context)
      .delete(chessPuzzles)
      .where(eq(chessPuzzles.id, puzzleId))
      .returning({ id: chessPuzzles.id });
    return rows.length > 0;
  }

  async findLearnerProfile(accountId: string): Promise<ChessLearnerProfileRecord | undefined> {
    const row = (
      await this.transactions
        .reader()
        .select()
        .from(chessLearnerProfiles)
        .where(eq(chessLearnerProfiles.accountId, accountId))
    )[0];
    return row ? mapLearnerProfileRow(row) : undefined;
  }

  async upsertLearnerProfile(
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
  ): Promise<ChessLearnerProfileRecord> {
    const now = new Date();
    const existing = await this.findLearnerProfile(profile.accountId);
    const merged = {
      accountId: profile.accountId,
      onboardingCompleted: profile.onboardingCompleted ?? existing?.onboardingCompleted ?? false,
      goalTrack: profile.goalTrack ?? existing?.goalTrack ?? 'tactical_vision',
      dailyGoalPuzzles: profile.dailyGoalPuzzles ?? existing?.dailyGoalPuzzles ?? 5,
      streak: profile.streak ?? existing?.streak ?? 0,
      estimatedElo: profile.estimatedElo ?? existing?.estimatedElo ?? 800,
      preferredLanguage: profile.preferredLanguage ?? existing?.preferredLanguage ?? 'vi',
      lastActiveDate: profile.lastActiveDate !== undefined ? profile.lastActiveDate : (existing?.lastActiveDate ?? null),
      updatedAt: now,
    };
    const [row] = await this.transactions
      .reader(context)
      .insert(chessLearnerProfiles)
      .values(merged)
      .onConflictDoUpdate({
        target: [chessLearnerProfiles.accountId],
        set: {
          onboardingCompleted: merged.onboardingCompleted,
          goalTrack: merged.goalTrack,
          dailyGoalPuzzles: merged.dailyGoalPuzzles,
          streak: merged.streak,
          estimatedElo: merged.estimatedElo,
          preferredLanguage: merged.preferredLanguage,
          lastActiveDate: merged.lastActiveDate,
          updatedAt: now,
        },
      })
      .returning();
    return mapLearnerProfileRow(row!);
  }

  async listMasteryForAccount(accountId: string): Promise<ChessMasteryStateRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessMasteryStates)
      .where(eq(chessMasteryStates.accountId, accountId));
    return rows.map(row => ({
      accountId: row.accountId,
      skillId: row.skillId,
      pMastery: row.pMastery,
      attemptsCount: row.attemptsCount,
      lastMisconceptionCode: row.lastMisconceptionCode ?? null,
      updatedAt: row.updatedAt,
    }));
  }

  async listAllMasteryStates(): Promise<ChessMasteryStateRecord[]> {
    const rows = await this.transactions.reader().select().from(chessMasteryStates);
    return rows.map(row => ({
      accountId: row.accountId,
      skillId: row.skillId,
      pMastery: row.pMastery,
      attemptsCount: row.attemptsCount,
      lastMisconceptionCode: row.lastMisconceptionCode ?? null,
      updatedAt: row.updatedAt,
    }));
  }

  async upsertMasteryState(
    state: Omit<ChessMasteryStateRecord, 'updatedAt'>,
    context?: TransactionContext,
  ): Promise<ChessMasteryStateRecord> {
    const now = new Date();
    const [row] = await this.transactions
      .reader(context)
      .insert(chessMasteryStates)
      .values({
        accountId: state.accountId,
        skillId: state.skillId,
        pMastery: state.pMastery,
        attemptsCount: state.attemptsCount,
        lastMisconceptionCode: state.lastMisconceptionCode,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [chessMasteryStates.accountId, chessMasteryStates.skillId],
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
      skillId: row!.skillId,
      pMastery: row!.pMastery,
      attemptsCount: row!.attemptsCount,
      lastMisconceptionCode: row!.lastMisconceptionCode ?? null,
      updatedAt: row!.updatedAt,
    };
  }

  async listSessionsForAccount(accountId: string, limit = 30): Promise<ChessSessionRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessSessions)
      .where(eq(chessSessions.accountId, accountId))
      .orderBy(desc(chessSessions.updatedAt))
      .limit(limit);
    return rows.map(mapSessionRow);
  }

  async listAllSessions(): Promise<ChessSessionRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessSessions)
      .orderBy(desc(chessSessions.updatedAt));
    return rows.map(mapSessionRow);
  }

  async findSessionById(sessionId: string): Promise<ChessSessionRecord | undefined> {
    if (!UUID_RE.test(sessionId)) return undefined;
    const row = (
      await this.transactions.reader().select().from(chessSessions).where(eq(chessSessions.id, sessionId))
    )[0];
    return row ? mapSessionRow(row) : undefined;
  }

  async createSession(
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
  ): Promise<ChessSessionRecord> {
    const now = new Date();
    const [row] = await this.transactions
      .reader(context)
      .insert(chessSessions)
      .values({
        ...(input.id ? { id: input.id } : {}),
        accountId: input.accountId,
        mode: input.mode,
        botElo: input.botElo,
        playerColor: input.playerColor,
        skillId: input.skillId,
        puzzleId: input.puzzleId,
        currentFen: input.currentFen,
        moveIndex: input.moveIndex ?? 0,
        pgnMovesJson: input.pgnMoves ?? [],
        scratchpadText: input.scratchpadText ?? '',
        status: input.status,
        language: input.language,
        currentHintLevel: input.currentHintLevel,
        parentSessionId: input.parentSessionId ?? null,
        detourSkillId: input.detourSkillId ?? null,
        turnCount: 0,
        latestAnnotationsJson: input.latestAnnotations ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapSessionRow(row!);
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
    context?: TransactionContext,
  ): Promise<ChessSessionRecord | undefined> {
    const values: Partial<typeof chessSessions.$inferInsert> = { updatedAt: new Date() };
    if (patch.currentFen !== undefined) values.currentFen = patch.currentFen;
    if (patch.moveIndex !== undefined) values.moveIndex = patch.moveIndex;
    if (patch.pgnMoves !== undefined) values.pgnMovesJson = patch.pgnMoves;
    if (patch.scratchpadText !== undefined) values.scratchpadText = patch.scratchpadText;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.language !== undefined) values.language = patch.language;
    if (patch.currentHintLevel !== undefined) values.currentHintLevel = patch.currentHintLevel;
    if (patch.turnCount !== undefined) values.turnCount = patch.turnCount;
    if (patch.latestAnnotations !== undefined) values.latestAnnotationsJson = patch.latestAnnotations;
    if (patch.solvedAt !== undefined) values.solvedAt = patch.solvedAt;

    const [row] = await this.transactions
      .reader(context)
      .update(chessSessions)
      .set(values)
      .where(eq(chessSessions.id, sessionId))
      .returning();
    return row ? mapSessionRow(row) : undefined;
  }

  async listTurnsForSession(sessionId: string): Promise<ChessTurnRecord[]> {
    if (!UUID_RE.test(sessionId)) return [];
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessTurns)
      .where(eq(chessTurns.sessionId, sessionId))
      .orderBy(asc(chessTurns.turnIndex), asc(chessTurns.createdAt));
    return rows.map(mapTurnRow);
  }

  async listAllTutorMisconceptionTurns(): Promise<Array<{ accountId: string; misconceptionCode: string | null }>> {
    const rows = await this.transactions
      .reader()
      .select({
        accountId: chessSessions.accountId,
        misconceptionCode: chessTurns.misconceptionCode,
      })
      .from(chessTurns)
      .innerJoin(chessSessions, eq(chessTurns.sessionId, chessSessions.id))
      .where(and(eq(chessTurns.role, 'tutor'), isNotNull(chessTurns.misconceptionCode)));
    return rows;
  }

  async appendTurn(
    input: Omit<ChessTurnRecord, 'id' | 'createdAt'>,
    context?: TransactionContext,
  ): Promise<ChessTurnRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(chessTurns)
      .values({
        sessionId: input.sessionId,
        turnIndex: input.turnIndex,
        role: input.role,
        content: input.content,
        language: input.language,
        hintLevel: input.hintLevel,
        moveUci: input.moveUci,
        moveSan: input.moveSan,
        fenAfter: input.fenAfter,
        evalCp: input.evalCp,
        moveQuality: input.moveQuality,
        misconceptionCode: input.misconceptionCode,
        boardAnnotationsJson: input.boardAnnotations,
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
    input: Omit<ChessGuardrailAuditRecord, 'id' | 'createdAt'>,
    context?: TransactionContext,
  ): Promise<ChessGuardrailAuditRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(chessGuardrailAudits)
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
      status: row!.status as ChessGuardrailAuditRecord['status'],
      injectionDetected: row!.injectionDetected,
      leakDetected: row!.leakDetected,
      rewriteAttempts: row!.rewriteAttempts,
      details: row!.detailsJson ?? {},
      createdAt: row!.createdAt,
    };
  }

  async listRecentGuardrailAudits(limit = 50): Promise<ChessGuardrailAuditRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessGuardrailAudits)
      .orderBy(desc(chessGuardrailAudits.createdAt))
      .limit(limit);
    return rows.map(row => ({
      id: row.id,
      sessionId: row.sessionId,
      accountId: row.accountId,
      studentMessage: row.studentMessage,
      status: row.status as ChessGuardrailAuditRecord['status'],
      injectionDetected: row.injectionDetected,
      leakDetected: row.leakDetected,
      rewriteAttempts: row.rewriteAttempts,
      details: row.detailsJson ?? {},
      createdAt: row.createdAt,
    }));
  }

  async countTotalTurns(): Promise<number> {
    const [row] = await this.transactions.reader().select({ total: count() }).from(chessTurns);
    return Number(row?.total ?? 0);
  }

  async listHitlNotes(sessionId: string): Promise<ChessHitlNoteRecord[]> {
    if (!UUID_RE.test(sessionId)) return [];
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessHitlNotes)
      .where(eq(chessHitlNotes.sessionId, sessionId))
      .orderBy(desc(chessHitlNotes.createdAt));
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
  ): Promise<ChessHitlNoteRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(chessHitlNotes)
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

  async listBenchmarkRuns(limit = 20): Promise<ChessBenchmarkRunRecord[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(chessBenchmarkRuns)
      .orderBy(desc(chessBenchmarkRuns.createdAt))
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
    input: { createdByAccountId: string | null; mode: BenchmarkMode; report: ChessBenchmarkReport },
    context?: TransactionContext,
  ): Promise<ChessBenchmarkRunRecord> {
    const [row] = await this.transactions
      .reader(context)
      .insert(chessBenchmarkRuns)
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
