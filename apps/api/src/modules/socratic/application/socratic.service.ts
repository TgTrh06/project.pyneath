import {
  DEFAULT_STARTING_FEN,
  type ChapterProgressItem,
  type ChessBenchmarkReport,
  type ChessLanguage,
  type ChessSessionView,
  type ChessStreamEvent,
  type ChessTurn,
  type CoachOverview,
  type CoachPuzzleView,
  type CoachSessionDetail,
  type CreateChessPuzzleInput,
  type CreateChessSessionInput,
  type CreateHitlNoteInput,
  type DiagnosticResult,
  type HitlNote,
  type KgConceptNode,
  type KgGraph,
  type LearnerDashboard,
  type LearnerMasteryRow,
  type LearnerProfile,
  type MisconceptionStat,
  type RunBenchmarkInput,
  type StartDetourInput,
  type StudentMemorySummary,
  type StudentPuzzleView,
  type SubmitChessChatInput,
  type SubmitChessMoveInput,
  type SubmitDiagnosticInput,
  type UpdateChessPuzzleInput,
  type UpdateLearnerProfileInput,
  type UpdateScratchpadInput,
} from '@pyneath/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { AccountIdentity, AccountProvisioning } from '../../identity/public-api';
import {
  computeBktTrace,
  computeZpdStatus,
  displayNameFromEmail,
  parseChessFen,
  sanitizeBoardAnnotations,
  stripDebugTags,
  toChessSessionView,
  toCoachPuzzleView,
  toHitlNoteDto,
  toLearnerProfileDto,
  toStudentChessTurnDto,
  toStudentPuzzleView,
  tryApplyMoveSquares,
  tryApplyUciMove,
  validatePuzzlePositionAndMoves,
  type ChessLearnerProfileRecord,
  type ChessMasteryStateRecord,
  type ChessMisconceptionRecord,
  type ChessPuzzleRecord,
  type ChessSessionRecord,
  type ChessSkillEdgeRecord,
  type ChessSkillRecord,
} from '../domain/socratic.types';
import type {
  AgentChessChatRequest,
  AgentChessTurnResult,
  SocraticAgentClient,
  SocraticPrivacyAccess,
  SocraticRealtimeEvents,
  SocraticRepository,
} from './socratic.ports';

const isCoach = (actor: AccountIdentity) => actor.role === 'instructor' || actor.role === 'admin';

export class SocraticService implements SocraticPrivacyAccess {
  constructor(
    private readonly repository: SocraticRepository,
    private readonly agentClient: SocraticAgentClient,
    private readonly realtime: SocraticRealtimeEvents,
    private readonly accounts: Pick<AccountProvisioning, 'listAccountsByIds' | 'listAccountsByRole'>,
    private readonly transactions: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  private buildGraphIndex(
    skills: ChessSkillRecord[],
    edges: ChessSkillEdgeRecord[],
  ) {
    const skillMap = new Map(skills.map(s => [s.id, s]));
    const prereqMap = new Map<string, string[]>();
    const dependentMap = new Map<string, string[]>();
    for (const s of skills) {
      prereqMap.set(s.id, []);
      dependentMap.set(s.id, []);
    }
    for (const edge of edges) {
      prereqMap.get(edge.toSkillId)?.push(edge.fromSkillId);
      dependentMap.get(edge.fromSkillId)?.push(edge.toSkillId);
    }
    return { skillMap, prereqMap, dependentMap };
  }

  private buildMasteryMap(
    skills: ChessSkillRecord[],
    states: ChessMasteryStateRecord[],
  ): Record<string, number> {
    const result: Record<string, number> = {};
    for (const s of skills) result[s.id] = s.bktParams.pL0;
    for (const st of states) result[st.skillId] = st.pMastery;
    return result;
  }

  private async ensureLearnerProfile(accountId: string): Promise<ChessLearnerProfileRecord> {
    const existing = await this.repository.findLearnerProfile(accountId);
    if (existing) return existing;
    return this.repository.upsertLearnerProfile({
      accountId,
      onboardingCompleted: false,
      goalTrack: 'tactical_vision',
      dailyGoalPuzzles: 5,
      streak: 0,
      estimatedElo: 800,
      preferredLanguage: 'vi',
      lastActiveDate: null,
    });
  }

  async getLearnerProfile(accountId: string): Promise<LearnerProfile> {
    const record = await this.ensureLearnerProfile(accountId);
    return toLearnerProfileDto(record);
  }

  async updateLearnerProfile(
    accountId: string,
    input: UpdateLearnerProfileInput,
  ): Promise<LearnerProfile> {
    await this.ensureLearnerProfile(accountId);
    const updated = await this.repository.upsertLearnerProfile({
      accountId,
      ...input,
    });
    return toLearnerProfileDto(updated);
  }

  async submitDiagnostic(
    accountId: string,
    input: SubmitDiagnosticInput,
  ): Promise<DiagnosticResult> {
    const [skills, edges, puzzles, existingStates] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listPuzzles(accountId),
      this.repository.listMasteryForAccount(accountId),
    ]);
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    const puzzleMap = new Map(puzzles.map(p => [p.id, p]));
    const stateMap = new Map(existingStates.map(s => [s.skillId, s]));
    const activeMastery = this.buildMasteryMap(skills, existingStates);

    let correctCount = 0;
    const masterySeeded: Record<string, number> = {};

    await this.transactions.run(async context => {
      for (const ans of input.answers) {
        const puzzle = puzzleMap.get(ans.puzzleId);
        if (!puzzle) throw new BusinessError('NOT_FOUND');
        const applied = tryApplyUciMove(puzzle.fen, ans.moveUci);
        if (!applied) throw new BusinessError('VALIDATION_FAILED');

        const isCorrect =
          puzzle.solutionMovesUci[0] === applied.moveUci || applied.isCheckmate;
        if (isCorrect) correctCount += 1;

        const skill = skillMap.get(puzzle.skillId);
        if (!skill) continue;

        const prior = activeMastery[skill.id] ?? skill.bktParams.pL0;
        const trace = computeBktTrace({
          skillId: skill.id,
          skillTitle: skill.titleVi,
          params: skill.bktParams,
          priorMastery: prior,
          isCorrect,
          hintLevel: 1,
          prerequisiteIds: prereqMap.get(skill.id) ?? [],
          masteryBySkill: activeMastery,
        });
        activeMastery[skill.id] = trace.updatedMastery;
        masterySeeded[skill.id] = trace.updatedMastery;

        const prevAttempts = stateMap.get(skill.id)?.attemptsCount ?? 0;
        await this.repository.upsertMasteryState(
          {
            accountId,
            skillId: skill.id,
            pMastery: trace.updatedMastery,
            attemptsCount: prevAttempts + 1,
            lastMisconceptionCode: stateMap.get(skill.id)?.lastMisconceptionCode ?? null,
          },
          context,
        );
      }

      const ratio = input.answers.length > 0 ? correctCount / input.answers.length : 0.4;
      const estimatedElo = Math.round(700 + ratio * 600);
      const todayStr = this.clock.now().toISOString().slice(0, 10);
      await this.repository.upsertLearnerProfile(
        {
          accountId,
          onboardingCompleted: true,
          estimatedElo,
          lastActiveDate: todayStr,
        },
        context,
      );
    });

    const ratio = input.answers.length > 0 ? correctCount / input.answers.length : 0.4;
    const estimatedElo = Math.round(700 + ratio * 600);
    const recommendedChapter: 1 | 2 | 3 | 4 =
      ratio >= 0.85 ? 3 : ratio >= 0.5 ? 2 : 1;
    const candidateSkill =
      skills.find(s => s.chapterNumber === recommendedChapter && (activeMastery[s.id] ?? s.bktParams.pL0) < 0.85) ??
      skills[0]!;

    return {
      submittedCount: input.answers.length,
      correctCount,
      estimatedElo,
      recommendedChapter,
      recommendedSkillId: candidateSkill.id,
      masterySeeded,
    };
  }

  async getLearnerDashboard(accountId: string): Promise<LearnerDashboard> {
    const [profileRecord, kg, puzzles, sessions] = await Promise.all([
      this.ensureLearnerProfile(accountId),
      this.getKg(accountId),
      this.listPuzzles(accountId),
      this.listSessionsForAccount(accountId),
    ]);

    const todayStr = this.clock.now().toISOString().slice(0, 10);
    const todayCompleted = sessions.filter(
      s => s.status === 'solved' && s.solvedAt && s.solvedAt.slice(0, 10) === todayStr,
    ).length;

    const dueReviewCount = kg.nodes.filter(
      n => n.zpdStatus === 'needs_remediation' || n.zpdStatus === 'zpd_ready',
    ).length;

    const readyOrRemediation = kg.nodes
      .filter(n => n.zpdStatus === 'needs_remediation' || n.zpdStatus === 'zpd_ready')
      .sort((a, b) => a.pMastery - b.pMastery);
    const weakestSkill = readyOrRemediation[0] ?? kg.nodes[0] ?? null;

    const recommendedPuzzle =
      (weakestSkill ? puzzles.find(p => p.skillId === weakestSkill.id) : undefined) ??
      puzzles[0] ??
      null;

    const chapterProgress: ChapterProgressItem[] = ([1, 2, 3, 4] as const).map(ch => {
      const nodes = kg.nodes.filter(n => n.chapterNumber === ch);
      const masteredCount = nodes.filter(n => n.pMastery >= n.targetMastery).length;
      const avgMastery =
        nodes.length > 0
          ? Math.round((nodes.reduce((acc, n) => acc + n.pMastery, 0) / nodes.length) * 10000) / 10000
          : 0;
      return {
        chapterNumber: ch,
        titleVi: nodes[0]?.chapterTitleVi ?? `Chương ${ch}`,
        titleEn: nodes[0]?.chapterTitleEn ?? `Chapter ${ch}`,
        masteredCount,
        totalCount: nodes.length,
        avgMastery,
      };
    });

    return {
      profile: toLearnerProfileDto(profileRecord),
      todayTarget: profileRecord.dailyGoalPuzzles,
      todayCompleted,
      dueReviewCount,
      weakestSkill,
      recommendedPuzzle,
      chapterProgress,
      recentSessions: sessions.slice(0, 8),
    };
  }

  async getPath(accountId: string): Promise<KgGraph> {
    return this.getKg(accountId);
  }

  async getKg(accountId: string): Promise<KgGraph> {
    const [skills, edges, states, kgStatus] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMasteryForAccount(accountId),
      this.agentClient.getKgStatus(),
    ]);
    const { prereqMap, dependentMap } = this.buildGraphIndex(skills, edges);
    const stateMap = new Map(states.map(s => [s.skillId, s]));
    const masteryBySkill = this.buildMasteryMap(skills, states);

    const nodes: KgConceptNode[] = skills.map(s => {
      const prereqs = prereqMap.get(s.id) ?? [];
      const dependents = dependentMap.get(s.id) ?? [];
      const pMastery = masteryBySkill[s.id] ?? s.bktParams.pL0;
      const state = stateMap.get(s.id);
      return {
        id: s.id,
        code: s.code,
        tier: s.tier,
        chapterNumber: s.chapterNumber,
        chapterTitleVi: s.chapterTitleVi,
        chapterTitleEn: s.chapterTitleEn,
        titleVi: s.titleVi,
        titleEn: s.titleEn,
        descriptionVi: s.descriptionVi,
        descriptionEn: s.descriptionEn,
        bktParams: s.bktParams,
        targetMastery: s.targetMastery,
        pMastery,
        zpdStatus: computeZpdStatus(pMastery, prereqs, masteryBySkill),
        prerequisiteIds: prereqs,
        dependentIds: dependents,
        attemptsCount: state?.attemptsCount ?? 0,
      };
    });

    return {
      backend: kgStatus.backend,
      nodes,
      edges,
    };
  }

  async listPuzzles(accountId: string): Promise<StudentPuzzleView[]> {
    const [skills, edges, puzzles] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listPuzzles(accountId),
    ]);
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    return puzzles.map(p =>
      toStudentPuzzleView(p, skillMap.get(p.skillId), prereqMap.get(p.skillId) ?? []),
    );
  }

  private async hydrateSessionView(
    session: ChessSessionRecord,
    puzzle: ChessPuzzleRecord | null,
    skills: ChessSkillRecord[],
    edges: ChessSkillEdgeRecord[],
    misconceptionMap: Map<string, ChessMisconceptionRecord>,
    masteryStates: ChessMasteryStateRecord[],
    audience: 'student' | 'coach' = 'student',
  ): Promise<ChessSessionView> {
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    const turns = await this.repository.listTurnsForSession(session.id);
    const activeMastery = this.buildMasteryMap(skills, masteryStates);
    const resolvedSkillId = puzzle?.skillId ?? session.skillId ?? 'chess_hanging_piece';
    return toChessSessionView({
      session,
      puzzle,
      skill: skillMap.get(resolvedSkillId),
      prerequisiteSkillIds: prereqMap.get(resolvedSkillId) ?? [],
      turns,
      misconceptions: misconceptionMap,
      activeMastery,
      audience,
    });
  }

  async listSessions(accountId: string): Promise<ChessSessionView[]> {
    return this.listSessionsForAccount(accountId);
  }

  async listSessionsForAccount(accountId: string): Promise<ChessSessionView[]> {
    const [sessions, skills, edges, misconceptions, masteryStates, puzzles] = await Promise.all([
      this.repository.listSessionsForAccount(accountId),
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(accountId),
      this.repository.listPuzzles(accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const puzzleMap = new Map(puzzles.map(p => [p.id, p]));

    const views: ChessSessionView[] = [];
    for (const session of sessions) {
      let puzzle: ChessPuzzleRecord | null = null;
      if (session.puzzleId) {
        puzzle = puzzleMap.get(session.puzzleId) ?? (await this.repository.findPuzzleById(session.puzzleId)) ?? null;
        if (!puzzle) continue;
      }
      views.push(
        await this.hydrateSessionView(session, puzzle, skills, edges, misconceptionMap, masteryStates, 'student'),
      );
    }
    return views;
  }

  async createSession(actor: AccountIdentity, input: CreateChessSessionInput): Promise<ChessSessionView> {
    const skills = await this.repository.listSkills();
    const skillIds = new Set(skills.map(s => s.id));
    const language: ChessLanguage = input.language ?? 'vi';

    let puzzle: ChessPuzzleRecord | null = null;
    let skillId: string | null = null;
    let currentFen = DEFAULT_STARTING_FEN;
    let playerColor = input.playerColor ?? 'w';
    let botElo = input.mode === 'practice_game' ? (input.botElo ?? 1000) : null;
    const pgnMoves: string[] = [];

    if (input.mode === 'practice_game') {
      skillId = input.skillId && skillIds.has(input.skillId) ? input.skillId : 'chess_center_development';
      currentFen = DEFAULT_STARTING_FEN;
      if (playerColor === 'b') {
        const botMove = await this.agentClient.chooseBotMove(currentFen, botElo ?? 1000, `${actor.id}:init`);
        currentFen = botMove.fenAfter;
        pgnMoves.push(botMove.moveSan);
      }
    } else if (input.mode === 'custom_fen') {
      if (!input.customFen) throw new BusinessError('VALIDATION_FAILED');
      const parsed = parseChessFen(input.customFen);
      if (!parsed || parsed.isGameOver()) {
        throw new BusinessError('VALIDATION_FAILED');
      }
      const analyzed = await this.agentClient.analyzeFen(parsed.fen(), language);
      const targetSkillId = skillIds.has(analyzed.skillId)
        ? analyzed.skillId
        : (skills[0]?.id ?? 'chess_hanging_piece');
      const checked = validatePuzzlePositionAndMoves(analyzed.fen, [analyzed.bestMoveUci]);
      if (!checked) throw new BusinessError('VALIDATION_FAILED');

      puzzle = await this.repository.createPuzzle({
        skillId: targetSkillId,
        difficulty: analyzed.difficulty,
        titleVi: analyzed.titleVi,
        titleEn: analyzed.titleEn,
        promptVi: analyzed.promptVi,
        promptEn: analyzed.promptEn,
        fen: analyzed.fen,
        sideToMove: checked.sideToMove,
        solutionMovesUci: [analyzed.bestMoveUci],
        solutionSan: checked.solutionSan,
        tacticalMotifNotes: analyzed.tacticalMotifNotes,
        isCustom: true,
        createdByAccountId: actor.id,
      });
      skillId = puzzle.skillId;
      currentFen = puzzle.fen;
      playerColor = puzzle.sideToMove;
      botElo = null;
    } else {
      // mode === 'puzzle'
      if (input.puzzleId) {
        puzzle = (await this.repository.findPuzzleById(input.puzzleId)) ?? null;
        if (!puzzle) throw new BusinessError('NOT_FOUND');
        if (puzzle.isCustom && puzzle.createdByAccountId && puzzle.createdByAccountId !== actor.id && !isCoach(actor)) {
          throw new BusinessError('FORBIDDEN');
        }
      } else if (input.skillId) {
        if (!skillIds.has(input.skillId)) throw new BusinessError('NOT_FOUND');
        puzzle = (await this.repository.findFoundationalPuzzleForSkill(input.skillId)) ?? null;
        if (!puzzle) throw new BusinessError('NOT_FOUND');
      } else {
        throw new BusinessError('VALIDATION_FAILED');
      }
      skillId = puzzle.skillId;
      currentFen = puzzle.fen;
      playerColor = puzzle.sideToMove;
      botElo = null;
    }

    const session = await this.repository.createSession({
      accountId: actor.id,
      mode: input.mode,
      botElo,
      playerColor,
      skillId,
      puzzleId: puzzle?.id ?? null,
      currentFen,
      moveIndex: 0,
      pgnMoves,
      scratchpadText: '',
      status: 'active',
      language,
      currentHintLevel: 1,
    });

    const [edges, misconceptions, masteryStates] = await Promise.all([
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(actor.id),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const view = await this.hydrateSessionView(
      session,
      puzzle,
      skills,
      edges,
      misconceptionMap,
      masteryStates,
      'student',
    );
    this.realtime.emitSessionUpdated(view);
    return view;
  }

  async getSession(actor: AccountIdentity, sessionId: string): Promise<ChessSessionView> {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');
    if (session.accountId !== actor.id && !isCoach(actor)) throw new BusinessError('FORBIDDEN');

    let puzzle: ChessPuzzleRecord | null = null;
    if (session.puzzleId) {
      puzzle = (await this.repository.findPuzzleById(session.puzzleId)) ?? null;
      if (!puzzle) throw new BusinessError('NOT_FOUND');
    }

    const [skills, edges, misconceptions, masteryStates] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(session.accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    return this.hydrateSessionView(
      session,
      puzzle,
      skills,
      edges,
      misconceptionMap,
      masteryStates,
      'student',
    );
  }

  async updateScratchpad(
    actor: AccountIdentity,
    sessionId: string,
    input: UpdateScratchpadInput,
  ): Promise<ChessSessionView> {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');
    if (session.accountId !== actor.id && !isCoach(actor)) throw new BusinessError('FORBIDDEN');

    const updated = await this.repository.updateSession(session.id, {
      scratchpadText: input.scratchpadText,
    });
    return this.getSession(actor, (updated ?? session).id);
  }

  async submitMove(
    actor: AccountIdentity,
    sessionId: string,
    input: SubmitChessMoveInput,
  ): Promise<{ turn: ChessTurn; session: ChessSessionView }> {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');
    if (session.accountId !== actor.id && !isCoach(actor)) throw new BusinessError('FORBIDDEN');

    let puzzle: ChessPuzzleRecord | null = null;
    if (session.puzzleId) {
      puzzle = (await this.repository.findPuzzleById(session.puzzleId)) ?? null;
      if (!puzzle) throw new BusinessError('NOT_FOUND');
    }

    const applied = tryApplyMoveSquares(session.currentFen, {
      from: input.from,
      to: input.to,
      promotion: input.promotion,
    });
    if (!applied) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const [skills, edges, misconceptions, existingTurns, masteryStates] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listTurnsForSession(session.id),
      this.repository.listMasteryForAccount(session.accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const activeMastery = this.buildMasteryMap(skills, masteryStates);
    const language = input.language ?? session.language;
    const skillId = puzzle?.skillId ?? session.skillId ?? 'chess_hanging_piece';
    const solutionMovesUci = puzzle?.solutionMovesUci ?? [];

    const engineResult = await this.agentClient.evaluateMove({
      sessionId: session.id,
      mode: session.mode,
      botElo: session.botElo,
      skillId,
      fen: session.currentFen,
      moveUci: applied.moveUci,
      solutionMovesUci,
      moveIndex: session.moveIndex,
      language,
      currentHintLevel: session.currentHintLevel,
      requestedHintLevel: input.requestedHintLevel,
      turnCount: session.turnCount,
      history: existingTurns.map(t => ({ role: t.role, content: t.content })),
      activeMastery,
    });

    // Compute board progression per SPEC §5.2
    let nextFen = session.currentFen;
    let nextMoveIndex = session.moveIndex;
    const nextPgnMoves = [...session.pgnMoves];
    let isSolved = engineResult.isSolved;

    if (session.mode === 'practice_game') {
      nextFen = applied.fenAfter;
      nextPgnMoves.push(applied.san);
      if (engineResult.botReplyUci) {
        const replyApplied = tryApplyUciMove(nextFen, engineResult.botReplyUci);
        if (replyApplied) {
          nextFen = replyApplied.fenAfter;
          nextPgnMoves.push(replyApplied.san);
          if (replyApplied.isGameOver) {
            isSolved = true;
          }
        }
      }
      if (applied.isGameOver) {
        isSolved = true;
      }
    } else {
      // 'puzzle' or 'custom_fen'
      if (engineResult.isPuzzleCorrect) {
        nextPgnMoves.push(applied.san);
        if (!isSolved && session.moveIndex < Math.max(0, solutionMovesUci.length - 1)) {
          const replyUci = engineResult.botReplyUci ?? solutionMovesUci[session.moveIndex + 1];
          const replyApplied = replyUci ? tryApplyUciMove(applied.fenAfter, replyUci) : null;
          if (replyApplied) {
            nextFen = replyApplied.fenAfter;
            nextPgnMoves.push(replyApplied.san);
            nextMoveIndex = session.moveIndex + 2;
            isSolved = nextMoveIndex >= solutionMovesUci.length;
          } else {
            nextFen = applied.fenAfter;
            nextMoveIndex = session.moveIndex + 1;
          }
        } else {
          nextFen = applied.fenAfter;
          nextMoveIndex = session.moveIndex + 1;
          isSolved = true;
        }
      } else {
        // Incorrect / blunder: keep current_fen at pre-blunder FEN for ~1.1s client refutation + soft rewind
        nextFen = session.currentFen;
      }
    }

    const forbiddenMoves = solutionMovesUci;
    const safeAnnotations = sanitizeBoardAnnotations(
      engineResult.boardAnnotations,
      forbiddenMoves,
      engineResult.hintLevel,
      nextFen,
    );
    const safeTutorMessage = stripDebugTags(engineResult.tutorMessage);
    const now = this.clock.now();

    const persisted = await this.transactions.run(async context => {
      await this.repository.appendTurn(
        {
          sessionId: session.id,
          turnIndex: session.turnCount + 1,
          role: 'student',
          content: applied.san,
          language,
          hintLevel: null,
          moveUci: applied.moveUci,
          moveSan: applied.san,
          fenAfter: applied.fenAfter,
          evalCp: engineResult.evalCp,
          moveQuality: engineResult.moveQuality,
          misconceptionCode: null,
          boardAnnotations: null,
          bktTrace: null,
          guardrailAudit: null,
          agentPipelineTrace: [],
          detourTriggered: false,
          isSolved: false,
        },
        context,
      );

      const tutorTurn = await this.repository.appendTurn(
        {
          sessionId: session.id,
          turnIndex: session.turnCount + 2,
          role: 'tutor',
          content: safeTutorMessage,
          language,
          hintLevel: engineResult.hintLevel,
          moveUci: engineResult.botReplyUci ?? applied.moveUci,
          moveSan: engineResult.botReplySan ?? applied.san,
          fenAfter: nextFen,
          evalCp: engineResult.evalCp,
          moveQuality: engineResult.moveQuality,
          misconceptionCode: engineResult.misconceptionCode,
          boardAnnotations: safeAnnotations,
          bktTrace: engineResult.bktTrace,
          guardrailAudit: engineResult.guardrailAudit,
          agentPipelineTrace: engineResult.agentPipelineTrace,
          detourTriggered: Boolean(engineResult.detourSuggestedSkillId),
          isSolved,
        },
        context,
      );

      const existingState = masteryStates.find(s => s.skillId === skillId);
      if (engineResult.bktTrace) {
        await this.repository.upsertMasteryState(
          {
            accountId: session.accountId,
            skillId,
            pMastery: engineResult.bktTrace.updatedMastery,
            attemptsCount: (existingState?.attemptsCount ?? 0) + 1,
            lastMisconceptionCode: engineResult.misconceptionCode ?? existingState?.lastMisconceptionCode ?? null,
          },
          context,
        );
      }

      await this.repository.recordGuardrailAudit(
        {
          sessionId: session.id,
          accountId: session.accountId,
          studentMessage: `${applied.san} (${applied.moveUci})`,
          status: engineResult.guardrailAudit.status,
          injectionDetected: engineResult.guardrailAudit.injectionDetected,
          leakDetected: engineResult.guardrailAudit.leakDetected,
          rewriteAttempts: engineResult.guardrailAudit.rewriteAttempts,
          details: {
            injectionPatterns: engineResult.guardrailAudit.injectionPatterns,
            leakReasons: engineResult.guardrailAudit.leakReasons,
            earnedConfirmation: engineResult.guardrailAudit.earnedConfirmation,
            chessRulesChecked: engineResult.guardrailAudit.chessRulesChecked,
          },
        },
        context,
      );

      const updatedSession = await this.repository.updateSession(
        session.id,
        {
          currentFen: nextFen,
          moveIndex: nextMoveIndex,
          pgnMoves: nextPgnMoves,
          turnCount: session.turnCount + 2,
          currentHintLevel: engineResult.hintLevel,
          language,
          latestAnnotations: safeAnnotations,
          status: isSolved ? 'solved' : session.status,
          solvedAt: isSolved ? (session.solvedAt ?? now) : session.solvedAt,
        },
        context,
      );

      if (isSolved && !session.solvedAt) {
        const prof = await this.repository.findLearnerProfile(session.accountId);
        const todayStr = now.toISOString().slice(0, 10);
        const nextStreak = prof
          ? prof.lastActiveDate === todayStr
            ? Math.max(1, prof.streak)
            : prof.streak + 1
          : 1;
        await this.repository.upsertLearnerProfile(
          {
            accountId: session.accountId,
            streak: nextStreak,
            lastActiveDate: todayStr,
          },
          context,
        );
      }

      return { tutorTurn, updatedSession: updatedSession ?? session };
    });

    const refreshedMastery = await this.repository.listMasteryForAccount(session.accountId);
    const view = await this.hydrateSessionView(
      persisted.updatedSession,
      puzzle,
      skills,
      edges,
      misconceptionMap,
      refreshedMastery,
      'student',
    );
    const turnDto = toStudentChessTurnDto(persisted.tutorTurn, misconceptionMap, forbiddenMoves);

    this.realtime.emitSessionUpdated(view);
    this.realtime.emitMasteryUpdated(session.accountId, view.activeMastery);

    return { turn: turnDto, session: view };
  }

  async prepareChat(actor: AccountIdentity, sessionId: string, input: SubmitChessChatInput) {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');
    if (session.accountId !== actor.id && !isCoach(actor)) throw new BusinessError('FORBIDDEN');

    let puzzle: ChessPuzzleRecord | null = null;
    if (session.puzzleId) {
      puzzle = (await this.repository.findPuzzleById(session.puzzleId)) ?? null;
      if (!puzzle) throw new BusinessError('NOT_FOUND');
    }

    const [skills, edges, misconceptions, existingTurns, masteryStates] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listTurnsForSession(session.id),
      this.repository.listMasteryForAccount(session.accountId),
    ]);
    const activeMastery = this.buildMasteryMap(skills, masteryStates);
    const language = input.language ?? session.language;
    const skillId = puzzle?.skillId ?? session.skillId ?? 'chess_hanging_piece';
    const lastRefutationSan =
      [...existingTurns]
        .reverse()
        .find(t => t.boardAnnotations?.refutationSan)?.boardAnnotations?.refutationSan ?? null;

    const agentRequest: AgentChessChatRequest = {
      sessionId: session.id,
      mode: session.mode,
      skillId,
      fen: session.currentFen,
      solutionMovesUci: puzzle?.solutionMovesUci ?? [],
      moveIndex: session.moveIndex,
      studentMessage: input.message,
      lastRefutationSan,
      language,
      currentHintLevel: session.currentHintLevel,
      requestedHintLevel: input.requestedHintLevel,
      turnCount: session.turnCount,
      activeMastery,
      history: existingTurns.map(t => ({ role: t.role, content: t.content })),
    };

    return {
      session,
      puzzle,
      skillId,
      skills,
      edges,
      misconceptions,
      masteryStates,
      language,
      agentRequest,
    };
  }

  private async persistChatOutcome(
    prepared: Awaited<ReturnType<SocraticService['prepareChat']>>,
    input: SubmitChessChatInput,
    result: AgentChessTurnResult,
  ): Promise<{ turn: ChessTurn; session: ChessSessionView }> {
    const { session, puzzle, skillId, skills, edges, misconceptions, masteryStates, language } = prepared;
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const forbiddenMoves = puzzle?.solutionMovesUci ?? [];
    const safeAnnotations = sanitizeBoardAnnotations(
      result.boardAnnotations,
      forbiddenMoves,
      result.hintLevel,
      session.currentFen,
    );
    const safeTutorMessage = stripDebugTags(result.tutorMessage);

    const persisted = await this.transactions.run(async context => {
      await this.repository.appendTurn(
        {
          sessionId: session.id,
          turnIndex: session.turnCount + 1,
          role: 'student',
          content: input.message,
          language,
          hintLevel: null,
          moveUci: null,
          moveSan: null,
          fenAfter: null,
          evalCp: null,
          moveQuality: null,
          misconceptionCode: null,
          boardAnnotations: null,
          bktTrace: null,
          guardrailAudit: null,
          agentPipelineTrace: [],
          detourTriggered: false,
          isSolved: false,
        },
        context,
      );

      const tutorTurn = await this.repository.appendTurn(
        {
          sessionId: session.id,
          turnIndex: session.turnCount + 2,
          role: 'tutor',
          content: safeTutorMessage,
          language,
          hintLevel: result.hintLevel,
          moveUci: null,
          moveSan: null,
          fenAfter: session.currentFen,
          evalCp: result.evalCp,
          moveQuality: result.moveQuality,
          misconceptionCode: result.misconceptionCode,
          boardAnnotations: safeAnnotations,
          bktTrace: result.bktTrace,
          guardrailAudit: result.guardrailAudit,
          agentPipelineTrace: result.agentPipelineTrace,
          detourTriggered: Boolean(result.detourSuggestedSkillId),
          isSolved: false,
        },
        context,
      );

      const existingState = masteryStates.find(s => s.skillId === skillId);
      if (result.bktTrace) {
        await this.repository.upsertMasteryState(
          {
            accountId: session.accountId,
            skillId,
            pMastery: result.bktTrace.updatedMastery,
            attemptsCount: (existingState?.attemptsCount ?? 0) + 1,
            lastMisconceptionCode: result.misconceptionCode ?? existingState?.lastMisconceptionCode ?? null,
          },
          context,
        );
      }

      await this.repository.recordGuardrailAudit(
        {
          sessionId: session.id,
          accountId: session.accountId,
          studentMessage: input.message,
          status: result.guardrailAudit.status,
          injectionDetected: result.guardrailAudit.injectionDetected,
          leakDetected: result.guardrailAudit.leakDetected,
          rewriteAttempts: result.guardrailAudit.rewriteAttempts,
          details: {
            injectionPatterns: result.guardrailAudit.injectionPatterns,
            leakReasons: result.guardrailAudit.leakReasons,
            earnedConfirmation: result.guardrailAudit.earnedConfirmation,
            chessRulesChecked: result.guardrailAudit.chessRulesChecked,
          },
        },
        context,
      );

      const updatedSession = await this.repository.updateSession(
        session.id,
        {
          turnCount: session.turnCount + 2,
          currentHintLevel: result.hintLevel,
          language,
          latestAnnotations: safeAnnotations,
        },
        context,
      );

      return { tutorTurn, updatedSession: updatedSession ?? session };
    });

    const refreshedMastery = await this.repository.listMasteryForAccount(session.accountId);
    const view = await this.hydrateSessionView(
      persisted.updatedSession,
      puzzle,
      skills,
      edges,
      misconceptionMap,
      refreshedMastery,
      'student',
    );
    const turnDto = toStudentChessTurnDto(persisted.tutorTurn, misconceptionMap, forbiddenMoves);

    this.realtime.emitSessionUpdated(view);
    this.realtime.emitMasteryUpdated(session.accountId, view.activeMastery);

    return { turn: turnDto, session: view };
  }

  async submitChat(
    actor: AccountIdentity,
    sessionId: string,
    input: SubmitChessChatInput,
  ): Promise<{ turn: ChessTurn; session: ChessSessionView }> {
    const prepared = await this.prepareChat(actor, sessionId, input);
    const result = await this.agentClient.runChat(prepared.agentRequest);
    return this.persistChatOutcome(prepared, input, result);
  }

  async streamChatPrepared(
    prepared: Awaited<ReturnType<SocraticService['prepareChat']>>,
    input: SubmitChessChatInput,
    onEvent: (event: ChessStreamEvent) => void | Promise<void>,
  ): Promise<{ turn: ChessTurn; session: ChessSessionView }> {
    const forbiddenMoves = prepared.puzzle?.solutionMovesUci ?? [];
    const result = await this.agentClient.streamChat(prepared.agentRequest, async event => {
      if (event.type === 'metadata') {
        const sanitizedMeta: ChessStreamEvent = {
          type: 'metadata',
          hintLevel: event.hintLevel,
          misconceptionTitle: event.misconceptionTitle ? stripDebugTags(event.misconceptionTitle) : null,
          boardAnnotations: sanitizeBoardAnnotations(
            event.boardAnnotations,
            forbiddenMoves,
            event.hintLevel,
            prepared.session.currentFen,
          ),
          moveQuality: event.moveQuality,
          evalCp: event.evalCp,
          botReplyUci: event.botReplyUci,
          botReplySan: event.botReplySan,
          detourSuggestedSkillId: event.detourSuggestedSkillId,
          isSolved: event.isSolved,
          misconceptionCode: null,
          bktTrace: null,
          guardrailAudit: null,
        };
        await onEvent(sanitizedMeta);
        return;
      }
      if (event.type === 'token') {
        await onEvent({ type: 'token', delta: stripDebugTags(event.delta) === '' && /\s+/.test(event.delta) ? event.delta : event.delta });
        return;
      }
      await onEvent(event);
    });
    const persisted = await this.persistChatOutcome(prepared, input, result);
    await onEvent({ type: 'done', turn: persisted.turn, session: persisted.session });
    return persisted;
  }

  async startDetour(
    actor: AccountIdentity,
    sessionId: string,
    input: StartDetourInput,
  ): Promise<ChessSessionView> {
    const parent = await this.repository.findSessionById(sessionId);
    if (!parent) throw new BusinessError('NOT_FOUND');
    if (parent.accountId !== actor.id && !isCoach(actor)) throw new BusinessError('FORBIDDEN');

    const puzzle = await this.repository.findFoundationalPuzzleForSkill(input.targetSkillId);
    if (!puzzle) throw new BusinessError('NOT_FOUND');

    const language = input.language ?? parent.language;
    const child = await this.transactions.run(async context => {
      if (parent.status === 'active') {
        await this.repository.updateSession(parent.id, { status: 'detour_active' }, context);
      }
      return this.repository.createSession(
        {
          accountId: parent.accountId,
          mode: 'puzzle',
          botElo: null,
          playerColor: puzzle.sideToMove,
          skillId: puzzle.skillId,
          puzzleId: puzzle.id,
          currentFen: puzzle.fen,
          moveIndex: 0,
          pgnMoves: [],
          scratchpadText: '',
          status: 'active',
          language,
          currentHintLevel: 1,
          parentSessionId: parent.id,
          detourSkillId: input.targetSkillId,
        },
        context,
      );
    });

    const [skills, edges, misconceptions, masteryStates] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(parent.accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const view = await this.hydrateSessionView(
      child,
      puzzle,
      skills,
      edges,
      misconceptionMap,
      masteryStates,
      'student',
    );
    this.realtime.emitSessionUpdated(view);
    return view;
  }

  async getMemory(accountId: string): Promise<StudentMemorySummary> {
    const [skills, states, sessions, misconceptions, allMiscTurns] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listMasteryForAccount(accountId),
      this.repository.listSessionsForAccount(accountId, 100),
      this.repository.listMisconceptions(),
      this.repository.listAllTutorMisconceptionTurns(),
    ]);

    const activeMastery = this.buildMasteryMap(skills, states);
    const masteredCount = Object.values(activeMastery).filter(v => v >= 0.85).length;
    const solvedCount = sessions.filter(s => s.status === 'solved').length;

    const counts = new Map<string, number>();
    for (const row of allMiscTurns) {
      if (row.accountId === accountId && row.misconceptionCode) {
        counts.set(row.misconceptionCode, (counts.get(row.misconceptionCode) ?? 0) + 1);
      }
    }
    const miscMap = new Map(misconceptions.map(m => [m.code, m]));
    const recentMisconceptions = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([code, count]) => {
        const meta = miscMap.get(code);
        return {
          code,
          titleVi: meta?.titleVi ?? code,
          titleEn: meta?.titleEn ?? code,
          count,
        };
      });

    return {
      activeMastery,
      masteredCount,
      solvedCount,
      recentMisconceptions,
    };
  }

  private assertCoach(actor: AccountIdentity): void {
    if (!isCoach(actor)) throw new BusinessError('FORBIDDEN');
  }

  async getCoachOverview(actor: AccountIdentity): Promise<CoachOverview> {
    this.assertCoach(actor);

    const [
      skills,
      edges,
      misconceptions,
      studentAccounts,
      allMastery,
      allSessions,
      allPuzzles,
      recentAuditsRaw,
      allMiscTurns,
      totalTurns,
    ] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.accounts.listAccountsByRole('student'),
      this.repository.listAllMasteryStates(),
      this.repository.listAllSessions(),
      this.repository.listPuzzles(),
      this.repository.listRecentGuardrailAudits(50),
      this.repository.listAllTutorMisconceptionTurns(),
      this.repository.countTotalTurns(),
    ]);

    const { prereqMap, dependentMap } = this.buildGraphIndex(skills, edges);

    const skillTotals = new Map<string, { sum: number; count: number; attempts: number }>();
    for (const m of allMastery) {
      const entry = skillTotals.get(m.skillId) ?? { sum: 0, count: 0, attempts: 0 };
      entry.sum += m.pMastery;
      entry.count += 1;
      entry.attempts += m.attemptsCount;
      skillTotals.set(m.skillId, entry);
    }

    const avgMasteryBySkill: Record<string, number> = {};
    for (const s of skills) {
      const stat = skillTotals.get(s.id);
      avgMasteryBySkill[s.id] =
        stat && stat.count > 0 ? Math.round((stat.sum / stat.count) * 10000) / 10000 : s.bktParams.pL0;
    }

    const overviewSkills: KgConceptNode[] = skills.map(s => {
      const prereqs = prereqMap.get(s.id) ?? [];
      const pMastery = avgMasteryBySkill[s.id] ?? s.bktParams.pL0;
      return {
        id: s.id,
        code: s.code,
        tier: s.tier,
        chapterNumber: s.chapterNumber,
        chapterTitleVi: s.chapterTitleVi,
        chapterTitleEn: s.chapterTitleEn,
        titleVi: s.titleVi,
        titleEn: s.titleEn,
        descriptionVi: s.descriptionVi,
        descriptionEn: s.descriptionEn,
        bktParams: s.bktParams,
        targetMastery: s.targetMastery,
        pMastery,
        zpdStatus: computeZpdStatus(pMastery, prereqs, avgMasteryBySkill),
        prerequisiteIds: prereqs,
        dependentIds: dependentMap.get(s.id) ?? [],
        attemptsCount: skillTotals.get(s.id)?.attempts ?? 0,
      };
    });

    const masteryByAccount = new Map<string, ChessMasteryStateRecord[]>();
    for (const row of allMastery) {
      const list = masteryByAccount.get(row.accountId) ?? [];
      list.push(row);
      masteryByAccount.set(row.accountId, list);
    }

    const solvedByAccount = new Map<string, number>();
    for (const s of allSessions) {
      if (s.status === 'solved') {
        solvedByAccount.set(s.accountId, (solvedByAccount.get(s.accountId) ?? 0) + 1);
      }
    }

    const accountMiscCounts = new Map<string, Map<string, number>>();
    const globalMiscCounts = new Map<string, number>();
    for (const row of allMiscTurns) {
      if (!row.misconceptionCode) continue;
      globalMiscCounts.set(row.misconceptionCode, (globalMiscCounts.get(row.misconceptionCode) ?? 0) + 1);
      const userMap = accountMiscCounts.get(row.accountId) ?? new Map<string, number>();
      userMap.set(row.misconceptionCode, (userMap.get(row.misconceptionCode) ?? 0) + 1);
      accountMiscCounts.set(row.accountId, userMap);
    }

    const learners: LearnerMasteryRow[] = studentAccounts
      .filter(a => !a.email.endsWith('@guest.pyneath.local'))
      .map(account => {
        const states = masteryByAccount.get(account.id) ?? [];
        const masteryMap = this.buildMasteryMap(skills, states);
        const vals = Object.values(masteryMap);
        const avgMastery =
          vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10000) / 10000 : 0;

        let topMisc: string | null = null;
        let topCount = 0;
        for (const [code, cnt] of accountMiscCounts.get(account.id) ?? []) {
          if (cnt > topCount) {
            topCount = cnt;
            topMisc = code;
          }
        }
        if (!topMisc) {
          topMisc = states.find(s => s.lastMisconceptionCode)?.lastMisconceptionCode ?? null;
        }

        return {
          accountId: account.id,
          displayName: displayNameFromEmail(account.email),
          email: account.email,
          masteryBySkill: masteryMap,
          avgMastery,
          solvedCount: solvedByAccount.get(account.id) ?? 0,
          topMisconceptionCode: topMisc,
        };
      });

    const totalMiscHits = [...globalMiscCounts.values()].reduce((a, b) => a + b, 0);
    const miscMetaMap = new Map(misconceptions.map(m => [m.code, m]));
    const misconceptionStats: MisconceptionStat[] = [...globalMiscCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => {
        const meta = miscMetaMap.get(code);
        return {
          code,
          titleVi: meta?.titleVi ?? code,
          titleEn: meta?.titleEn ?? code,
          skillId: meta?.skillId ?? 'chess_hanging_piece',
          count,
          share: totalMiscHits > 0 ? Math.round((count / totalMiscHits) * 10000) / 10000 : 0,
        };
      });

    const auditAccounts = await this.accounts.listAccountsByIds(recentAuditsRaw.map(a => a.accountId));
    const emailById = new Map(auditAccounts.map(a => [a.id, a.email]));
    const sessionMap = new Map(allSessions.map(s => [s.id, s]));
    const puzzleMap = new Map(allPuzzles.map(p => [p.id, p]));

    const recentAudits = recentAuditsRaw.map(a => {
      const sess = sessionMap.get(a.sessionId);
      const puz = sess?.puzzleId ? puzzleMap.get(sess.puzzleId) : undefined;
      return {
        id: a.id,
        sessionId: a.sessionId,
        accountEmail: emailById.get(a.accountId) ?? a.accountId,
        puzzleTitle: puz?.titleVi ?? sess?.skillId ?? 'Practice Game',
        studentMessage: a.studentMessage,
        status: a.status,
        injectionDetected: a.injectionDetected,
        leakDetected: a.leakDetected,
        rewriteAttempts: a.rewriteAttempts,
        createdAt: a.createdAt.toISOString(),
      };
    });

    const auditCount = recentAuditsRaw.length;
    const unblockedLeaks = recentAuditsRaw.filter(a => a.leakDetected && a.status === 'pass').length;
    const zeroLeakRate = auditCount > 0 ? Math.round((1 - unblockedLeaks / auditCount) * 10000) / 10000 : 1;
    const injectionTotal = recentAuditsRaw.filter(a => a.injectionDetected).length;
    const injectionBlocked = recentAuditsRaw.filter(
      a => a.injectionDetected && a.status === 'blocked_injection',
    ).length;
    const injectionBlockRate =
      injectionTotal > 0 ? Math.round((injectionBlocked / injectionTotal) * 10000) / 10000 : 1;

    return {
      skills: overviewSkills,
      learners,
      misconceptionStats,
      recentAudits,
      totalTurns,
      zeroLeakRate,
      injectionBlockRate,
    };
  }

  async listCoachPuzzles(actor: AccountIdentity): Promise<CoachPuzzleView[]> {
    this.assertCoach(actor);
    const [skills, edges, puzzles] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listPuzzles(actor.id),
    ]);
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    return puzzles.map(p =>
      toCoachPuzzleView(p, skillMap.get(p.skillId), prereqMap.get(p.skillId) ?? []),
    );
  }

  async createCoachPuzzle(actor: AccountIdentity, input: CreateChessPuzzleInput): Promise<CoachPuzzleView> {
    this.assertCoach(actor);
    const [skills, edges] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
    ]);
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    if (!skillMap.has(input.skillId)) throw new BusinessError('VALIDATION_FAILED');

    const checked = validatePuzzlePositionAndMoves(input.fen, input.solutionMovesUci);
    if (!checked) throw new BusinessError('VALIDATION_FAILED');

    const created = await this.repository.createPuzzle({
      ...input,
      sideToMove: checked.sideToMove,
      solutionSan: checked.solutionSan,
      isCustom: false,
      createdByAccountId: actor.id,
    });
    return toCoachPuzzleView(
      created,
      skillMap.get(created.skillId),
      prereqMap.get(created.skillId) ?? [],
    );
  }

  async updateCoachPuzzle(
    actor: AccountIdentity,
    puzzleId: string,
    input: UpdateChessPuzzleInput,
  ): Promise<CoachPuzzleView> {
    this.assertCoach(actor);
    const existing = await this.repository.findPuzzleById(puzzleId);
    if (!existing) throw new BusinessError('NOT_FOUND');

    const [skills, edges] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
    ]);
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    if (input.skillId && !skillMap.has(input.skillId)) throw new BusinessError('VALIDATION_FAILED');

    const nextFen = input.fen ?? existing.fen;
    const nextMoves = input.solutionMovesUci ?? existing.solutionMovesUci;
    const checked = validatePuzzlePositionAndMoves(nextFen, nextMoves);
    if (!checked) throw new BusinessError('VALIDATION_FAILED');

    const updated = await this.repository.updatePuzzle(puzzleId, {
      ...input,
      sideToMove: checked.sideToMove,
      solutionSan: checked.solutionSan,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    return toCoachPuzzleView(
      updated,
      skillMap.get(updated.skillId),
      prereqMap.get(updated.skillId) ?? [],
    );
  }

  async deleteCoachPuzzle(actor: AccountIdentity, puzzleId: string): Promise<void> {
    this.assertCoach(actor);
    const deleted = await this.repository.deletePuzzle(puzzleId);
    if (!deleted) throw new BusinessError('NOT_FOUND');
  }

  async getCoachSessionDetail(actor: AccountIdentity, sessionId: string): Promise<CoachSessionDetail> {
    this.assertCoach(actor);
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');

    let puzzle: ChessPuzzleRecord | null = null;
    if (session.puzzleId) {
      puzzle = (await this.repository.findPuzzleById(session.puzzleId)) ?? null;
      if (!puzzle) throw new BusinessError('NOT_FOUND');
    }

    const [skills, edges, misconceptions, masteryStates, notes] = await Promise.all([
      this.repository.listSkills(),
      this.repository.listSkillEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(session.accountId),
      this.repository.listHitlNotes(session.id),
    ]);
    const { skillMap, prereqMap } = this.buildGraphIndex(skills, edges);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));

    const sessionView = await this.hydrateSessionView(
      session,
      puzzle,
      skills,
      edges,
      misconceptionMap,
      masteryStates,
      'coach',
    );
    const coachPuzzle = puzzle
      ? toCoachPuzzleView(puzzle, skillMap.get(puzzle.skillId), prereqMap.get(puzzle.skillId) ?? [])
      : null;

    const noteAuthors = await this.accounts.listAccountsByIds(notes.map(n => n.instructorAccountId));
    const emailById = new Map(noteAuthors.map(a => [a.id, a.email]));

    return {
      session: sessionView,
      puzzle: coachPuzzle,
      notes: notes.map(n => toHitlNoteDto(n, emailById.get(n.instructorAccountId) ?? actor.email)),
    };
  }

  async addHitlNote(
    actor: AccountIdentity,
    sessionId: string,
    input: CreateHitlNoteInput,
  ): Promise<HitlNote> {
    this.assertCoach(actor);
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');

    const saved = await this.repository.addHitlNote({
      sessionId: session.id,
      instructorAccountId: actor.id,
      note: input.note,
    });
    return toHitlNoteDto(saved, actor.email);
  }

  async listBenchmarks(actor: AccountIdentity): Promise<ChessBenchmarkReport[]> {
    this.assertCoach(actor);
    const runs = await this.repository.listBenchmarkRuns(20);
    return runs.map(r => r.report);
  }

  async runBenchmark(actor: AccountIdentity, input: RunBenchmarkInput): Promise<ChessBenchmarkReport> {
    this.assertCoach(actor);
    const report = await this.agentClient.runBenchmarks(input.mode, input.maxItems);
    await this.repository.saveBenchmarkRun({
      createdByAccountId: actor.id,
      mode: input.mode,
      report,
    });
    return report;
  }
}
