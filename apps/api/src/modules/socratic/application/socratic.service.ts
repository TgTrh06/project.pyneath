import type {
  BenchmarkReport,
  CreateHitlNoteInput,
  CreateProblemInput,
  CreateSessionInput,
  HitlNote,
  InstructorOverview,
  InstructorProblemView,
  InstructorSessionDetail,
  KgConceptNode,
  KgGraph,
  LearnerMasteryRow,
  MisconceptionStat,
  RunBenchmarkInput,
  SocraticSessionView,
  SocraticStreamEvent,
  SocraticTurn,
  StartDetourInput,
  StudentMemorySummary,
  StudentProblemView,
  SubmitTurnInput,
  UpdateProblemInput,
} from '@pyneath/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { AccountIdentity, AccountProvisioning } from '../../identity/public-api';
import {
  computeZpdStatus,
  displayNameFromEmail,
  toHitlNoteDto,
  toInstructorProblemView,
  toSocraticSessionView,
  toSocraticTurnDto,
  toStudentProblemView,
  type SocraticConceptEdgeRecord,
  type SocraticConceptRecord,
  type SocraticMasteryStateRecord,
  type SocraticMisconceptionRecord,
  type SocraticProblemRecord,
  type SocraticSessionRecord,
} from '../domain/socratic.types';
import type {
  AgentTurnRequest,
  SocraticAgentClient,
  SocraticPrivacyAccess,
  SocraticRealtimeEvents,
  SocraticRepository,
} from './socratic.ports';

const isInstructor = (actor: AccountIdentity) => actor.role === 'instructor' || actor.role === 'admin';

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
    concepts: SocraticConceptRecord[],
    edges: SocraticConceptEdgeRecord[],
  ) {
    const conceptMap = new Map(concepts.map(c => [c.id, c]));
    const prereqMap = new Map<string, string[]>();
    const dependentMap = new Map<string, string[]>();
    for (const c of concepts) {
      prereqMap.set(c.id, []);
      dependentMap.set(c.id, []);
    }
    for (const edge of edges) {
      prereqMap.get(edge.toConceptId)?.push(edge.fromConceptId);
      dependentMap.get(edge.fromConceptId)?.push(edge.toConceptId);
    }
    return { conceptMap, prereqMap, dependentMap };
  }

  private buildMasteryMap(
    concepts: SocraticConceptRecord[],
    states: SocraticMasteryStateRecord[],
  ): Record<string, number> {
    const result: Record<string, number> = {};
    for (const c of concepts) result[c.id] = c.bktParams.pL0;
    for (const s of states) result[s.conceptId] = s.pMastery;
    return result;
  }

  async getKg(accountId: string): Promise<KgGraph> {
    const [concepts, edges, states, kgStatus] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMasteryForAccount(accountId),
      this.agentClient.getKgStatus(),
    ]);
    const { prereqMap, dependentMap } = this.buildGraphIndex(concepts, edges);
    const stateMap = new Map(states.map(s => [s.conceptId, s]));
    const masteryByConcept = this.buildMasteryMap(concepts, states);

    const nodes: KgConceptNode[] = concepts.map(c => {
      const prereqs = prereqMap.get(c.id) ?? [];
      const dependents = dependentMap.get(c.id) ?? [];
      const pMastery = masteryByConcept[c.id] ?? c.bktParams.pL0;
      const state = stateMap.get(c.id);
      return {
        id: c.id,
        code: c.code,
        tier: c.tier,
        titleVi: c.titleVi,
        titleEn: c.titleEn,
        descriptionVi: c.descriptionVi,
        descriptionEn: c.descriptionEn,
        bktParams: c.bktParams,
        pMastery,
        zpdStatus: computeZpdStatus(pMastery, prereqs, masteryByConcept),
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

  async listProblems(accountId: string): Promise<StudentProblemView[]> {
    const [concepts, edges, problems] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listProblems(accountId),
    ]);
    const { conceptMap, prereqMap } = this.buildGraphIndex(concepts, edges);
    return problems.map(p =>
      toStudentProblemView(p, conceptMap.get(p.conceptId), prereqMap.get(p.conceptId) ?? []),
    );
  }

  private async hydrateSessionView(
    session: SocraticSessionRecord,
    problem: SocraticProblemRecord,
    concepts: SocraticConceptRecord[],
    edges: SocraticConceptEdgeRecord[],
    misconceptionMap: Map<string, SocraticMisconceptionRecord>,
    masteryStates: SocraticMasteryStateRecord[],
  ): Promise<SocraticSessionView> {
    const { conceptMap, prereqMap } = this.buildGraphIndex(concepts, edges);
    const turns = await this.repository.listTurnsForSession(session.id);
    const activeMastery = this.buildMasteryMap(concepts, masteryStates);
    return toSocraticSessionView({
      session,
      problem,
      concept: conceptMap.get(problem.conceptId),
      prerequisiteConceptIds: prereqMap.get(problem.conceptId) ?? [],
      turns,
      misconceptions: misconceptionMap,
      activeMastery,
    });
  }

  async listSessions(accountId: string): Promise<SocraticSessionView[]> {
    return this.listSessionsForAccount(accountId);
  }

  async listSessionsForAccount(accountId: string): Promise<SocraticSessionView[]> {
    const [sessions, concepts, edges, misconceptions, masteryStates, problems] = await Promise.all([
      this.repository.listSessionsForAccount(accountId),
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(accountId),
      this.repository.listProblems(accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const problemMap = new Map(problems.map(p => [p.id, p]));

    const views: SocraticSessionView[] = [];
    for (const session of sessions) {
      const problem = problemMap.get(session.problemId) ?? (await this.repository.findProblemById(session.problemId));
      if (!problem) continue;
      views.push(
        await this.hydrateSessionView(session, problem, concepts, edges, misconceptionMap, masteryStates),
      );
    }
    return views;
  }

  async createSession(actor: AccountIdentity, input: CreateSessionInput): Promise<SocraticSessionView> {
    const concepts = await this.repository.listConcepts();
    const conceptIds = new Set(concepts.map(c => c.id));
    let problem: SocraticProblemRecord | undefined;

    if (input.problemId) {
      problem = await this.repository.findProblemById(input.problemId);
      if (!problem) throw new BusinessError('NOT_FOUND');
      if (problem.isCustom && problem.createdByAccountId && problem.createdByAccountId !== actor.id && !isInstructor(actor)) {
        throw new BusinessError('FORBIDDEN');
      }
    } else if (input.conceptId) {
      if (!conceptIds.has(input.conceptId)) throw new BusinessError('NOT_FOUND');
      problem = await this.repository.findFoundationalProblemForConcept(input.conceptId);
      if (!problem) throw new BusinessError('NOT_FOUND');
    } else if (input.customProblemPrompt) {
      const analyzed = await this.agentClient.analyzeProblem(input.customProblemPrompt, input.language);
      const targetConceptId = conceptIds.has(analyzed.conceptId)
        ? analyzed.conceptId
        : (concepts[0]?.id ?? 'alg_linear_eq');
      problem = await this.repository.createProblem({
        conceptId: targetConceptId,
        difficulty: analyzed.difficulty,
        titleVi: analyzed.titleVi,
        titleEn: analyzed.titleEn,
        promptVi: analyzed.promptVi,
        promptEn: analyzed.promptEn,
        canonicalAnswer: analyzed.canonicalAnswer,
        solutionSteps: analyzed.solutionSteps.length > 0 ? analyzed.solutionSteps : ['Guided derivation required.'],
        isCustom: true,
        createdByAccountId: actor.id,
      });
    } else {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const session = await this.repository.createSession({
      accountId: actor.id,
      problemId: problem.id,
      status: 'active',
      language: input.language,
      currentHintLevel: 1,
    });

    const [edges, misconceptions, masteryStates] = await Promise.all([
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(actor.id),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const view = await this.hydrateSessionView(session, problem, concepts, edges, misconceptionMap, masteryStates);
    this.realtime.emitSessionUpdated(view);
    return view;
  }

  async getSession(actor: AccountIdentity, sessionId: string): Promise<SocraticSessionView> {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');
    if (session.accountId !== actor.id && !isInstructor(actor)) throw new BusinessError('FORBIDDEN');

    const problem = await this.repository.findProblemById(session.problemId);
    if (!problem) throw new BusinessError('NOT_FOUND');

    const [concepts, edges, misconceptions, masteryStates] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(session.accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    return this.hydrateSessionView(session, problem, concepts, edges, misconceptionMap, masteryStates);
  }

  async prepareTurn(actor: AccountIdentity, sessionId: string, input: SubmitTurnInput) {
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');
    if (session.accountId !== actor.id && !isInstructor(actor)) throw new BusinessError('FORBIDDEN');

    const problem = await this.repository.findProblemById(session.problemId);
    if (!problem) throw new BusinessError('NOT_FOUND');

    const [concepts, edges, misconceptions, existingTurns, masteryStates] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.repository.listTurnsForSession(session.id),
      this.repository.listMasteryForAccount(session.accountId),
    ]);
    const { conceptMap } = this.buildGraphIndex(concepts, edges);
    const concept = conceptMap.get(problem.conceptId);
    const activeMastery = this.buildMasteryMap(concepts, masteryStates);
    const language = input.language ?? session.language;

    const agentRequest: AgentTurnRequest = {
      sessionId: session.id,
      problemId: problem.id,
      conceptId: problem.conceptId,
      conceptTitle: concept ? (language === 'en' ? concept.titleEn : concept.titleVi) : problem.conceptId,
      problemPrompt: language === 'en' ? problem.promptEn : problem.promptVi,
      canonicalAnswer: problem.canonicalAnswer,
      solutionSteps: problem.solutionSteps,
      studentMessage: input.message,
      language,
      currentHintLevel: session.currentHintLevel,
      requestedHintLevel: input.requestedHintLevel,
      turnCount: session.turnCount,
      activeMastery,
      history: existingTurns.map(t => ({ role: t.role, content: t.content })),
    };

    return {
      session,
      problem,
      concepts,
      edges,
      misconceptions,
      masteryStates,
      language,
      agentRequest,
    };
  }

  private async persistTurnOutcome(
    prepared: Awaited<ReturnType<SocraticService['prepareTurn']>>,
    input: SubmitTurnInput,
    result: Awaited<ReturnType<SocraticAgentClient['runTurn']>>,
  ): Promise<{ turn: SocraticTurn; session: SocraticSessionView }> {
    const { session, problem, concepts, edges, misconceptions, masteryStates, language } = prepared;
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const now = this.clock.now();

    const persisted = await this.transactions.run(async context => {
      await this.repository.appendTurn(
        {
          sessionId: session.id,
          turnIndex: session.turnCount + 1,
          role: 'student',
          content: input.message,
          language,
          hintLevel: null,
          misconceptionCode: null,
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
          content: result.tutorMessage,
          language,
          hintLevel: result.hintLevel,
          misconceptionCode: result.misconceptionCode,
          bktTrace: result.bktTrace,
          guardrailAudit: result.guardrailAudit,
          agentPipelineTrace: result.agentPipelineTrace,
          detourTriggered: Boolean(result.detourSuggestedConceptId),
          isSolved: result.isSolved,
        },
        context,
      );

      const existingState = masteryStates.find(s => s.conceptId === problem.conceptId);
      if (result.bktTrace) {
        await this.repository.upsertMasteryState(
          {
            accountId: session.accountId,
            conceptId: problem.conceptId,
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
            sympyChecked: result.guardrailAudit.sympyChecked,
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
          status: result.isSolved ? 'solved' : session.status,
          solvedAt: result.isSolved ? (session.solvedAt ?? now) : session.solvedAt,
        },
        context,
      );

      return { tutorTurn, updatedSession: updatedSession ?? session };
    });

    const refreshedMastery = await this.repository.listMasteryForAccount(session.accountId);
    const view = await this.hydrateSessionView(
      persisted.updatedSession,
      problem,
      concepts,
      edges,
      misconceptionMap,
      refreshedMastery,
    );
    const turnDto = toSocraticTurnDto(persisted.tutorTurn, misconceptionMap);

    this.realtime.emitSessionUpdated(view);
    this.realtime.emitMasteryUpdated(session.accountId, view.activeMastery);

    return { turn: turnDto, session: view };
  }

  async submitTurn(
    actor: AccountIdentity,
    sessionId: string,
    input: SubmitTurnInput,
  ): Promise<{ turn: SocraticTurn; session: SocraticSessionView }> {
    const prepared = await this.prepareTurn(actor, sessionId, input);
    const result = await this.agentClient.runTurn(prepared.agentRequest);
    return this.persistTurnOutcome(prepared, input, result);
  }

  async streamTurnPrepared(
    prepared: Awaited<ReturnType<SocraticService['prepareTurn']>>,
    input: SubmitTurnInput,
    onEvent: (event: SocraticStreamEvent) => void | Promise<void>,
  ): Promise<{ turn: SocraticTurn; session: SocraticSessionView }> {
    const result = await this.agentClient.streamTurn(prepared.agentRequest, onEvent);
    const persisted = await this.persistTurnOutcome(prepared, input, result);
    await onEvent({ type: 'done', turn: persisted.turn, session: persisted.session });
    return persisted;
  }

  async startDetour(
    actor: AccountIdentity,
    sessionId: string,
    input: StartDetourInput,
  ): Promise<SocraticSessionView> {
    const parent = await this.repository.findSessionById(sessionId);
    if (!parent) throw new BusinessError('NOT_FOUND');
    if (parent.accountId !== actor.id && !isInstructor(actor)) throw new BusinessError('FORBIDDEN');

    const problem = await this.repository.findFoundationalProblemForConcept(input.targetConceptId);
    if (!problem) throw new BusinessError('NOT_FOUND');

    const language = input.language ?? parent.language;
    const child = await this.transactions.run(async context => {
      if (parent.status === 'active') {
        await this.repository.updateSession(parent.id, { status: 'detour_active' }, context);
      }
      return this.repository.createSession(
        {
          accountId: parent.accountId,
          problemId: problem.id,
          status: 'active',
          language,
          currentHintLevel: 1,
          parentSessionId: parent.id,
          detourConceptId: input.targetConceptId,
        },
        context,
      );
    });

    const [concepts, edges, misconceptions, masteryStates] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(parent.accountId),
    ]);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));
    const view = await this.hydrateSessionView(child, problem, concepts, edges, misconceptionMap, masteryStates);
    this.realtime.emitSessionUpdated(view);
    return view;
  }

  async getMemory(accountId: string): Promise<StudentMemorySummary> {
    const [concepts, states, sessions, misconceptions, allMiscTurns] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listMasteryForAccount(accountId),
      this.repository.listSessionsForAccount(accountId, 100),
      this.repository.listMisconceptions(),
      this.repository.listAllTutorMisconceptionTurns(),
    ]);

    const activeMastery = this.buildMasteryMap(concepts, states);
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

  private assertInstructor(actor: AccountIdentity): void {
    if (!isInstructor(actor)) throw new BusinessError('FORBIDDEN');
  }

  async getInstructorOverview(actor: AccountIdentity): Promise<InstructorOverview> {
    this.assertInstructor(actor);

    const [
      concepts,
      edges,
      misconceptions,
      studentAccounts,
      allMastery,
      allSessions,
      allProblems,
      recentAuditsRaw,
      allMiscTurns,
      totalTurns,
    ] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.accounts.listAccountsByRole('student'),
      this.repository.listAllMasteryStates(),
      this.repository.listAllSessions(),
      this.repository.listProblems(),
      this.repository.listRecentGuardrailAudits(50),
      this.repository.listAllTutorMisconceptionTurns(),
      this.repository.countTotalTurns(),
    ]);

    const { prereqMap, dependentMap } = this.buildGraphIndex(concepts, edges);

    // Average mastery across cohort per concept for overview KG
    const conceptTotals = new Map<string, { sum: number; count: number; attempts: number }>();
    for (const m of allMastery) {
      const entry = conceptTotals.get(m.conceptId) ?? { sum: 0, count: 0, attempts: 0 };
      entry.sum += m.pMastery;
      entry.count += 1;
      entry.attempts += m.attemptsCount;
      conceptTotals.set(m.conceptId, entry);
    }

    const avgMasteryByConcept: Record<string, number> = {};
    for (const c of concepts) {
      const stat = conceptTotals.get(c.id);
      avgMasteryByConcept[c.id] = stat && stat.count > 0 ? Math.round((stat.sum / stat.count) * 10000) / 10000 : c.bktParams.pL0;
    }

    const overviewConcepts: KgConceptNode[] = concepts.map(c => {
      const prereqs = prereqMap.get(c.id) ?? [];
      const pMastery = avgMasteryByConcept[c.id] ?? c.bktParams.pL0;
      return {
        id: c.id,
        code: c.code,
        tier: c.tier,
        titleVi: c.titleVi,
        titleEn: c.titleEn,
        descriptionVi: c.descriptionVi,
        descriptionEn: c.descriptionEn,
        bktParams: c.bktParams,
        pMastery,
        zpdStatus: computeZpdStatus(pMastery, prereqs, avgMasteryByConcept),
        prerequisiteIds: prereqs,
        dependentIds: dependentMap.get(c.id) ?? [],
        attemptsCount: conceptTotals.get(c.id)?.attempts ?? 0,
      };
    });

    const masteryByAccount = new Map<string, SocraticMasteryStateRecord[]>();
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
        const masteryMap = this.buildMasteryMap(concepts, states);
        const vals = Object.values(masteryMap);
        const avgMastery = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10000) / 10000 : 0;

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
          masteryByConcept: masteryMap,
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
          domain: meta?.domain ?? 'general',
          count,
          share: totalMiscHits > 0 ? Math.round((count / totalMiscHits) * 10000) / 10000 : 0,
        };
      });

    const auditAccounts = await this.accounts.listAccountsByIds(recentAuditsRaw.map(a => a.accountId));
    const emailById = new Map(auditAccounts.map(a => [a.id, a.email]));
    const sessionMap = new Map(allSessions.map(s => [s.id, s]));
    const problemMap = new Map(allProblems.map(p => [p.id, p]));

    const recentAudits = recentAuditsRaw.map(a => {
      const sess = sessionMap.get(a.sessionId);
      const prob = sess ? problemMap.get(sess.problemId) : undefined;
      return {
        id: a.id,
        sessionId: a.sessionId,
        accountEmail: emailById.get(a.accountId) ?? a.accountId,
        problemTitle: prob?.titleVi ?? sess?.problemId ?? 'Problem',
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
    const injectionBlocked = recentAuditsRaw.filter(a => a.injectionDetected && a.status === 'blocked_injection').length;
    const injectionBlockRate = injectionTotal > 0 ? Math.round((injectionBlocked / injectionTotal) * 10000) / 10000 : 1;

    return {
      concepts: overviewConcepts,
      learners,
      misconceptionStats,
      recentAudits,
      totalTurns,
      zeroLeakRate,
      injectionBlockRate,
    };
  }

  async listInstructorProblems(actor: AccountIdentity): Promise<InstructorProblemView[]> {
    this.assertInstructor(actor);
    const [concepts, edges, problems] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listProblems(actor.id),
    ]);
    const { conceptMap, prereqMap } = this.buildGraphIndex(concepts, edges);
    return problems.map(p =>
      toInstructorProblemView(p, conceptMap.get(p.conceptId), prereqMap.get(p.conceptId) ?? []),
    );
  }

  async createInstructorProblem(actor: AccountIdentity, input: CreateProblemInput): Promise<InstructorProblemView> {
    this.assertInstructor(actor);
    const [concepts, edges] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
    ]);
    const { conceptMap, prereqMap } = this.buildGraphIndex(concepts, edges);
    if (!conceptMap.has(input.conceptId)) throw new BusinessError('VALIDATION_FAILED');

    const created = await this.repository.createProblem({
      ...input,
      isCustom: false,
      createdByAccountId: actor.id,
    });
    return toInstructorProblemView(
      created,
      conceptMap.get(created.conceptId),
      prereqMap.get(created.conceptId) ?? [],
    );
  }

  async updateInstructorProblem(
    actor: AccountIdentity,
    problemId: string,
    input: UpdateProblemInput,
  ): Promise<InstructorProblemView> {
    this.assertInstructor(actor);
    const [concepts, edges] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
    ]);
    const { conceptMap, prereqMap } = this.buildGraphIndex(concepts, edges);
    if (input.conceptId && !conceptMap.has(input.conceptId)) throw new BusinessError('VALIDATION_FAILED');

    const updated = await this.repository.updateProblem(problemId, input);
    if (!updated) throw new BusinessError('NOT_FOUND');

    return toInstructorProblemView(
      updated,
      conceptMap.get(updated.conceptId),
      prereqMap.get(updated.conceptId) ?? [],
    );
  }

  async deleteInstructorProblem(actor: AccountIdentity, problemId: string): Promise<void> {
    this.assertInstructor(actor);
    const deleted = await this.repository.deleteProblem(problemId);
    if (!deleted) throw new BusinessError('NOT_FOUND');
  }

  async getInstructorSessionDetail(actor: AccountIdentity, sessionId: string): Promise<InstructorSessionDetail> {
    this.assertInstructor(actor);
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');

    const problem = await this.repository.findProblemById(session.problemId);
    if (!problem) throw new BusinessError('NOT_FOUND');

    const [concepts, edges, misconceptions, masteryStates, notes] = await Promise.all([
      this.repository.listConcepts(),
      this.repository.listConceptEdges(),
      this.repository.listMisconceptions(),
      this.repository.listMasteryForAccount(session.accountId),
      this.repository.listHitlNotes(session.id),
    ]);
    const { conceptMap, prereqMap } = this.buildGraphIndex(concepts, edges);
    const misconceptionMap = new Map(misconceptions.map(m => [m.code, m]));

    const sessionView = await this.hydrateSessionView(
      session,
      problem,
      concepts,
      edges,
      misconceptionMap,
      masteryStates,
    );
    const instructorProblem = toInstructorProblemView(
      problem,
      conceptMap.get(problem.conceptId),
      prereqMap.get(problem.conceptId) ?? [],
    );

    const noteAuthors = await this.accounts.listAccountsByIds(notes.map(n => n.instructorAccountId));
    const emailById = new Map(noteAuthors.map(a => [a.id, a.email]));

    return {
      session: sessionView,
      problem: instructorProblem,
      notes: notes.map(n => toHitlNoteDto(n, emailById.get(n.instructorAccountId) ?? actor.email)),
    };
  }

  async addHitlNote(
    actor: AccountIdentity,
    sessionId: string,
    input: CreateHitlNoteInput,
  ): Promise<HitlNote> {
    this.assertInstructor(actor);
    const session = await this.repository.findSessionById(sessionId);
    if (!session) throw new BusinessError('NOT_FOUND');

    const saved = await this.repository.addHitlNote({
      sessionId: session.id,
      instructorAccountId: actor.id,
      note: input.note,
    });
    return toHitlNoteDto(saved, actor.email);
  }

  async listBenchmarks(): Promise<BenchmarkReport[]> {
    const runs = await this.repository.listBenchmarkRuns(20);
    return runs.map(r => r.report);
  }

  async runBenchmark(actor: AccountIdentity, input: RunBenchmarkInput): Promise<BenchmarkReport> {
    const report = await this.agentClient.runBenchmarks(input.mode, input.maxItems);
    await this.repository.saveBenchmarkRun({
      createdByAccountId: actor.id,
      mode: input.mode,
      report,
    });
    return report;
  }
}
