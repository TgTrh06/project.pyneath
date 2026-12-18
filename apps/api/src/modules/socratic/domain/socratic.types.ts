import type {
  AgentPipelineTraceStep,
  BenchmarkReport,
  BktMathTrace,
  BktParams,
  GuardrailAudit,
  HintLevel,
  HitlNote,
  InstructorProblemView,
  MisconceptionSeverity,
  ProblemDifficulty,
  SessionStatus,
  SocraticLanguage,
  SocraticSessionView,
  SocraticTurn,
  StudentProblemView,
  ZpdStatus,
} from '@pyneath/contracts';

export interface SocraticConceptRecord {
  id: string;
  code: string;
  tier: number;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  bktParams: BktParams;
  createdAt: Date;
}

export interface SocraticConceptEdgeRecord {
  fromConceptId: string;
  toConceptId: string;
  relation: 'PREREQUISITE_OF';
  weight: number;
}

export interface SocraticMisconceptionRecord {
  code: string;
  domain: string;
  titleVi: string;
  titleEn: string;
  remediationPromptVi: string;
  remediationPromptEn: string;
  severity: MisconceptionSeverity;
}

export interface SocraticProblemRecord {
  id: string;
  slug: string;
  conceptId: string;
  difficulty: ProblemDifficulty;
  titleVi: string;
  titleEn: string;
  promptVi: string;
  promptEn: string;
  canonicalAnswer: string;
  solutionSteps: string[];
  isCustom: boolean;
  createdByAccountId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SocraticMasteryStateRecord {
  accountId: string;
  conceptId: string;
  pMastery: number;
  attemptsCount: number;
  lastMisconceptionCode: string | null;
  updatedAt: Date;
}

export interface SocraticSessionRecord {
  id: string;
  accountId: string;
  problemId: string;
  status: SessionStatus;
  language: SocraticLanguage;
  currentHintLevel: HintLevel;
  parentSessionId: string | null;
  detourConceptId: string | null;
  turnCount: number;
  solvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SocraticTurnRecord {
  id: string;
  sessionId: string;
  turnIndex: number;
  role: 'student' | 'tutor' | 'system';
  content: string;
  language: SocraticLanguage;
  hintLevel: HintLevel | null;
  misconceptionCode: string | null;
  bktTrace: BktMathTrace | null;
  guardrailAudit: GuardrailAudit | null;
  agentPipelineTrace: AgentPipelineTraceStep[];
  detourTriggered: boolean;
  isSolved: boolean;
  createdAt: Date;
}

export interface SocraticGuardrailAuditRecord {
  id: string;
  sessionId: string;
  accountId: string;
  studentMessage: string;
  status: GuardrailAudit['status'];
  injectionDetected: boolean;
  leakDetected: boolean;
  rewriteAttempts: number;
  details: Record<string, unknown>;
  createdAt: Date;
}

export interface SocraticHitlNoteRecord {
  id: string;
  sessionId: string;
  instructorAccountId: string;
  note: string;
  createdAt: Date;
}

export interface SocraticBenchmarkRunRecord {
  id: string;
  createdByAccountId: string | null;
  mode: 'offline' | 'live';
  report: BenchmarkReport;
  createdAt: Date;
}

export const HINT_DISCOUNT: Record<HintLevel, number> = {
  1: 1.0,
  2: 0.75,
  3: 0.5,
  4: 0.35,
};

export function clampMastery(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Mastery value must be finite, got ${String(value)}`);
  }
  return Math.round(Math.min(0.99, Math.max(0.01, value)) * 1_000_000) / 1_000_000;
}

export function computeZpdStatus(
  pMastery: number,
  prerequisiteIds: string[],
  masteryByConcept: Record<string, number>,
  defaultMasteryByConcept?: Record<string, number>,
): ZpdStatus {
  for (const prereqId of prerequisiteIds) {
    const prereqMastery = masteryByConcept[prereqId] ?? defaultMasteryByConcept?.[prereqId] ?? 0.25;
    if (prereqMastery < 0.7) {
      return 'locked';
    }
  }
  if (pMastery >= 0.85) return 'mastered';
  if (pMastery >= 0.35) return 'zpd_ready';
  return 'needs_remediation';
}

export function computeBktTrace(input: {
  conceptId: string;
  conceptTitle: string;
  params: BktParams;
  priorMastery: number;
  isCorrect: boolean;
  hintLevel: HintLevel;
  prerequisiteIds: string[];
  masteryByConcept: Record<string, number>;
  defaultMasteryByConcept?: Record<string, number>;
}): BktMathTrace {
  const { params, priorMastery, isCorrect, hintLevel, prerequisiteIds, masteryByConcept, defaultMasteryByConcept } = input;
  if (
    !Number.isFinite(params.pG) ||
    !Number.isFinite(params.pS) ||
    !Number.isFinite(params.pL0) ||
    !Number.isFinite(params.pT) ||
    !(0 < params.pG && params.pG < 0.5) ||
    !(0 < params.pS && params.pS < 0.5) ||
    params.pG + params.pS >= 1
  ) {
    throw new Error('Invalid BKT parameters');
  }
  const pPrev = clampMastery(priorMastery);
  const discount = HINT_DISCOUNT[hintLevel];
  const effectivePT = Math.round(params.pT * discount * 1_000_000) / 1_000_000;

  let posterior: number;
  if (isCorrect) {
    const num = pPrev * (1 - params.pS);
    const den = num + (1 - pPrev) * params.pG;
    posterior = den > 0 ? num / den : pPrev;
  } else {
    const num = pPrev * params.pS;
    const den = num + (1 - pPrev) * (1 - params.pG);
    posterior = den > 0 ? num / den : pPrev;
  }
  const posteriorEvidence = Math.round(posterior * 1_000_000) / 1_000_000;

  const updatedMastery = clampMastery(posterior + (1 - posterior) * effectivePT);
  const zpdStatusBefore = computeZpdStatus(pPrev, prerequisiteIds, masteryByConcept, defaultMasteryByConcept);
  const zpdStatusAfter = computeZpdStatus(updatedMastery, prerequisiteIds, masteryByConcept, defaultMasteryByConcept);

  const formulaSteps = [
    `Prior mastery P(L_{t-1}) = ${pPrev.toFixed(4)} (ZPD: ${zpdStatusBefore})`,
    `Hint-Discounted Transition (L${hintLevel}, d=${discount.toFixed(2)}): P(T_eff) = ${params.pT.toFixed(2)} * ${discount.toFixed(2)} = ${effectivePT.toFixed(4)}`,
    isCorrect
      ? `P(L_{t-1} | obs=1) = [${pPrev.toFixed(4)} * (1 - ${params.pS.toFixed(2)})] / [${pPrev.toFixed(4)} * (1 - ${params.pS.toFixed(2)}) + (1 - ${pPrev.toFixed(4)}) * ${params.pG.toFixed(2)}] = ${posteriorEvidence.toFixed(4)}`
      : `P(L_{t-1} | obs=0) = [${pPrev.toFixed(4)} * ${params.pS.toFixed(2)}] / [${pPrev.toFixed(4)} * ${params.pS.toFixed(2)} + (1 - ${pPrev.toFixed(4)}) * (1 - ${params.pG.toFixed(2)})] = ${posteriorEvidence.toFixed(4)}`,
    `P(L_t) = clamp(${posteriorEvidence.toFixed(4)} + (1 - ${posteriorEvidence.toFixed(4)}) * ${effectivePT.toFixed(4)}, 0.01, 0.99) = ${updatedMastery.toFixed(4)} (ZPD: ${zpdStatusAfter})`,
  ];

  return {
    conceptId: input.conceptId,
    conceptTitle: input.conceptTitle,
    isCorrect,
    hintLevelUsed: hintLevel,
    hintDiscount: discount,
    effectivePT,
    priorMastery: pPrev,
    posteriorEvidence,
    updatedMastery,
    formulaSteps,
    zpdStatusBefore,
    zpdStatusAfter,
    params,
  };
}

/**
 * Zero-Leak Invariant Mapper:
 * Explicitly constructs StudentProblemView with safe metadata only.
 * NEVER includes canonicalAnswer or solutionSteps.
 */
export function toStudentProblemView(
  problem: SocraticProblemRecord,
  concept?: Pick<SocraticConceptRecord, 'titleVi' | 'titleEn'>,
  prerequisiteConceptIds: string[] = [],
): StudentProblemView {
  return {
    id: problem.id,
    slug: problem.slug,
    conceptId: problem.conceptId,
    conceptTitleVi: concept?.titleVi ?? problem.conceptId,
    conceptTitleEn: concept?.titleEn ?? problem.conceptId,
    difficulty: problem.difficulty,
    titleVi: problem.titleVi,
    titleEn: problem.titleEn,
    promptVi: problem.promptVi,
    promptEn: problem.promptEn,
    prerequisiteConceptIds: [...prerequisiteConceptIds],
    isCustom: problem.isCustom,
  };
}

export function toInstructorProblemView(
  problem: SocraticProblemRecord,
  concept?: Pick<SocraticConceptRecord, 'titleVi' | 'titleEn'>,
  prerequisiteConceptIds: string[] = [],
): InstructorProblemView {
  return {
    ...toStudentProblemView(problem, concept, prerequisiteConceptIds),
    canonicalAnswer: problem.canonicalAnswer,
    solutionSteps: [...problem.solutionSteps],
    createdAt: problem.createdAt.toISOString(),
    updatedAt: problem.updatedAt.toISOString(),
  };
}

export function toSocraticTurnDto(
  turn: SocraticTurnRecord,
  misconceptionMap: Map<string, SocraticMisconceptionRecord>,
): SocraticTurn {
  const misc = turn.misconceptionCode ? misconceptionMap.get(turn.misconceptionCode) : undefined;
  return {
    id: turn.id,
    sessionId: turn.sessionId,
    turnIndex: turn.turnIndex,
    role: turn.role,
    content: turn.content,
    language: turn.language,
    hintLevel: turn.hintLevel,
    misconceptionCode: turn.misconceptionCode,
    misconceptionTitle: misc ? (turn.language === 'en' ? misc.titleEn : misc.titleVi) : null,
    bktTrace: turn.bktTrace,
    guardrailAudit: turn.guardrailAudit,
    agentPipelineTrace: turn.agentPipelineTrace,
    detourTriggered: turn.detourTriggered,
    isSolved: turn.isSolved,
    createdAt: turn.createdAt.toISOString(),
  };
}

export function toSocraticSessionView(input: {
  session: SocraticSessionRecord;
  problem: SocraticProblemRecord;
  concept?: Pick<SocraticConceptRecord, 'titleVi' | 'titleEn'>;
  prerequisiteConceptIds: string[];
  turns: SocraticTurnRecord[];
  misconceptions: Map<string, SocraticMisconceptionRecord>;
  activeMastery: Record<string, number>;
}): SocraticSessionView {
  return {
    id: input.session.id,
    accountId: input.session.accountId,
    problem: toStudentProblemView(input.problem, input.concept, input.prerequisiteConceptIds),
    status: input.session.status,
    language: input.session.language,
    currentHintLevel: input.session.currentHintLevel,
    parentSessionId: input.session.parentSessionId,
    detourConceptId: input.session.detourConceptId,
    turnCount: input.session.turnCount,
    solvedAt: input.session.solvedAt ? input.session.solvedAt.toISOString() : null,
    turns: input.turns.map(t => toSocraticTurnDto(t, input.misconceptions)),
    activeMastery: { ...input.activeMastery },
    createdAt: input.session.createdAt.toISOString(),
    updatedAt: input.session.updatedAt.toISOString(),
  };
}

export function toHitlNoteDto(note: SocraticHitlNoteRecord, instructorEmail: string): HitlNote {
  return {
    id: note.id,
    sessionId: note.sessionId,
    instructorId: note.instructorAccountId,
    instructorEmail,
    note: note.note,
    createdAt: note.createdAt.toISOString(),
  };
}

export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'Learner';
  if (local === 'student') return 'Student Demo';
  if (local === 'instructor') return 'Instructor Demo';
  const match = local.match(/^learner(\d+)$/i);
  if (match) return `Learner ${match[1]}`;
  return local.replace(/[._-]+/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
}
