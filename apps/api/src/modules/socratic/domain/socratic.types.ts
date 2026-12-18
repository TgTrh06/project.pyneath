import { Chess, type Square as ChessJsSquare } from 'chess.js';
import type {
  AgentPipelineTraceStep,
  AttackArrow,
  BktMathTrace,
  BktParams,
  BoardAnnotations,
  BotElo,
  ChessBenchmarkReport,
  ChessLanguage,
  ChessSessionView,
  ChessTurn,
  CoachPuzzleView,
  GoalTrack,
  GuardrailAudit,
  HintLevel,
  HitlNote,
  LearnerProfile,
  MisconceptionSeverity,
  MoveQuality,
  PlayerColor,
  PuzzleDifficulty,
  SessionMode,
  SessionStatus,
  StudentPuzzleView,
  ZpdStatus,
} from '@pyneath/contracts';

export interface ChessSkillRecord {
  id: string;
  code: string;
  tier: number;
  chapterNumber: 1 | 2 | 3 | 4;
  chapterTitleVi: string;
  chapterTitleEn: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  bktParams: BktParams;
  targetMastery: number;
  createdAt: Date;
}

export interface ChessSkillEdgeRecord {
  fromSkillId: string;
  toSkillId: string;
  relation: 'PREREQUISITE_OF';
  weight: number;
}

export interface ChessMisconceptionRecord {
  code: string;
  skillId: string;
  titleVi: string;
  titleEn: string;
  remediationPromptVi: string;
  remediationPromptEn: string;
  severity: MisconceptionSeverity;
}

export interface ChessPuzzleRecord {
  id: string;
  slug: string;
  skillId: string;
  difficulty: PuzzleDifficulty;
  titleVi: string;
  titleEn: string;
  promptVi: string;
  promptEn: string;
  fen: string;
  sideToMove: PlayerColor;
  solutionMovesUci: string[];
  solutionSan: string[];
  tacticalMotifNotes: string;
  isCustom: boolean;
  createdByAccountId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChessLearnerProfileRecord {
  accountId: string;
  onboardingCompleted: boolean;
  goalTrack: GoalTrack;
  dailyGoalPuzzles: number;
  streak: number;
  estimatedElo: number;
  preferredLanguage: ChessLanguage;
  lastActiveDate: string | null;
  updatedAt: Date;
}

export interface ChessMasteryStateRecord {
  accountId: string;
  skillId: string;
  pMastery: number;
  attemptsCount: number;
  lastMisconceptionCode: string | null;
  updatedAt: Date;
}

export interface ChessSessionRecord {
  id: string;
  accountId: string;
  mode: SessionMode;
  botElo: BotElo | null;
  playerColor: PlayerColor;
  skillId: string | null;
  puzzleId: string | null;
  currentFen: string;
  moveIndex: number;
  pgnMoves: string[];
  scratchpadText: string;
  status: SessionStatus;
  language: ChessLanguage;
  currentHintLevel: HintLevel;
  parentSessionId: string | null;
  detourSkillId: string | null;
  turnCount: number;
  latestAnnotations: BoardAnnotations | null;
  solvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChessTurnRecord {
  id: string;
  sessionId: string;
  turnIndex: number;
  role: 'student' | 'tutor' | 'system';
  content: string;
  language: ChessLanguage;
  hintLevel: HintLevel | null;
  moveUci: string | null;
  moveSan: string | null;
  fenAfter: string | null;
  evalCp: number | null;
  moveQuality: MoveQuality | null;
  misconceptionCode: string | null;
  boardAnnotations: BoardAnnotations | null;
  bktTrace: BktMathTrace | null;
  guardrailAudit: GuardrailAudit | null;
  agentPipelineTrace: AgentPipelineTraceStep[];
  detourTriggered: boolean;
  isSolved: boolean;
  createdAt: Date;
}

export interface ChessGuardrailAuditRecord {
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

export interface ChessHitlNoteRecord {
  id: string;
  sessionId: string;
  instructorAccountId: string;
  note: string;
  createdAt: Date;
}

export interface ChessBenchmarkRunRecord {
  id: string;
  createdByAccountId: string | null;
  mode: 'offline' | 'live';
  report: ChessBenchmarkReport;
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
  masteryBySkill: Record<string, number>,
  defaultMasteryBySkill?: Record<string, number>,
): ZpdStatus {
  for (const prereqId of prerequisiteIds) {
    const prereqMastery = masteryBySkill[prereqId] ?? defaultMasteryBySkill?.[prereqId] ?? 0.25;
    if (prereqMastery < 0.7) {
      return 'locked';
    }
  }
  if (pMastery >= 0.85) return 'mastered';
  if (pMastery >= 0.35) return 'zpd_ready';
  return 'needs_remediation';
}

export function computeBktTrace(input: {
  skillId: string;
  skillTitle: string;
  params: BktParams;
  priorMastery: number;
  isCorrect: boolean;
  hintLevel: HintLevel;
  prerequisiteIds: string[];
  masteryBySkill: Record<string, number>;
  defaultMasteryBySkill?: Record<string, number>;
}): BktMathTrace {
  const { params, priorMastery, isCorrect, hintLevel, prerequisiteIds, masteryBySkill, defaultMasteryBySkill } = input;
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
  const zpdStatusBefore = computeZpdStatus(pPrev, prerequisiteIds, masteryBySkill, defaultMasteryBySkill);
  const zpdStatusAfter = computeZpdStatus(updatedMastery, prerequisiteIds, masteryBySkill, defaultMasteryBySkill);

  const formulaSteps = [
    `Prior mastery P(L_{t-1}) = ${pPrev.toFixed(4)} (ZPD: ${zpdStatusBefore})`,
    `Hint-Discounted Transition (L${hintLevel}, d=${discount.toFixed(2)}): P(T_eff) = ${params.pT.toFixed(2)} * ${discount.toFixed(2)} = ${effectivePT.toFixed(4)}`,
    isCorrect
      ? `P(L_{t-1} | obs=1) = [${pPrev.toFixed(4)} * (1 - ${params.pS.toFixed(2)})] / [${pPrev.toFixed(4)} * (1 - ${params.pS.toFixed(2)}) + (1 - ${pPrev.toFixed(4)}) * ${params.pG.toFixed(2)}] = ${posteriorEvidence.toFixed(4)}`
      : `P(L_{t-1} | obs=0) = [${pPrev.toFixed(4)} * ${params.pS.toFixed(2)}] / [${pPrev.toFixed(4)} * ${params.pS.toFixed(2)} + (1 - ${pPrev.toFixed(4)}) * (1 - ${params.pG.toFixed(2)})] = ${posteriorEvidence.toFixed(4)}`,
    `P(L_t) = clamp(${posteriorEvidence.toFixed(4)} + (1 - ${posteriorEvidence.toFixed(4)}) * ${effectivePT.toFixed(4)}, 0.01, 0.99) = ${updatedMastery.toFixed(4)} (ZPD: ${zpdStatusAfter})`,
  ];

  return {
    skillId: input.skillId,
    skillTitle: input.skillTitle,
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

// ============================================================================
// Chess.js v1.x try/catch Helpers (throw-safe)
// ============================================================================

export function parseChessFen(fen: string): Chess | null {
  try {
    const chess = new Chess(fen);
    const board = chess.board();
    let hasWhiteKing = false;
    let hasBlackKing = false;
    for (const rank of board) {
      for (const cell of rank) {
        if (cell?.type === 'k' && cell.color === 'w') hasWhiteKing = true;
        if (cell?.type === 'k' && cell.color === 'b') hasBlackKing = true;
      }
    }
    if (!hasWhiteKing || !hasBlackKing) return null;
    return chess;
  } catch {
    return null;
  }
}

export function validatePuzzlePositionAndMoves(
  fen: string,
  solutionMovesUci: string[],
): { sideToMove: PlayerColor; solutionSan: string[] } | null {
  if (!Array.isArray(solutionMovesUci) || solutionMovesUci.length === 0) return null;
  const chess = parseChessFen(fen);
  if (!chess || chess.isGameOver()) return null;

  const sideToMove: PlayerColor = chess.turn() === 'b' ? 'b' : 'w';
  const solutionSan: string[] = [];

  for (const uci of solutionMovesUci) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
    try {
      const moved = chess.move({
        from: uci.slice(0, 2) as ChessJsSquare,
        to: uci.slice(2, 4) as ChessJsSquare,
        ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
      });
      solutionSan.push(moved.san);
    } catch {
      return null;
    }
  }
  return { sideToMove, solutionSan };
}

export function tryApplyUciMove(
  fen: string,
  uci: string,
): {
  moveUci: string;
  san: string;
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  fenAfter: string;
  isCheckmate: boolean;
  isStalemate: boolean;
  isGameOver: boolean;
} | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const chess = parseChessFen(fen);
  if (!chess) return null;
  try {
    const promotion = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
    const moved = chess.move({
      from: uci.slice(0, 2) as ChessJsSquare,
      to: uci.slice(2, 4) as ChessJsSquare,
      ...(promotion ? { promotion } : {}),
    });
    return {
      moveUci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
      san: moved.san,
      from: moved.from,
      to: moved.to,
      promotion: moved.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
      fenAfter: chess.fen(),
      isCheckmate: chess.isCheckmate(),
      isStalemate: chess.isStalemate(),
      isGameOver: chess.isGameOver(),
    };
  } catch {
    return null;
  }
}

export function tryApplyMoveSquares(
  fen: string,
  input: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' },
): {
  moveUci: string;
  san: string;
  fenAfter: string;
  isCheckmate: boolean;
  isStalemate: boolean;
  isGameOver: boolean;
} | null {
  const chess = parseChessFen(fen);
  if (!chess) return null;
  try {
    const moved = chess.move({
      from: input.from as ChessJsSquare,
      to: input.to as ChessJsSquare,
      ...(input.promotion ? { promotion: input.promotion } : {}),
    });
    return {
      moveUci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
      san: moved.san,
      fenAfter: chess.fen(),
      isCheckmate: chess.isCheckmate(),
      isStalemate: chess.isStalemate(),
      isGameOver: chess.isGameOver(),
    };
  } catch {
    return null;
  }
}

// ============================================================================
// Zero-Leak & Zero-Jargon Sanitizers and DTO Mappers
// ============================================================================

const DEBUG_TAG_PATTERNS: RegExp[] = [
  /\[L[1-4]\]/gi,
  /\(\s*L[1-4]\s*\)/gi,
  /\bCHESS-\d{2}\b/gi,
  /\bBKT\b/g,
  /\bZPD\b/g,
  /\bGuardrail\b/gi,
  /\bVIN-02\b/gi,
];

export function stripDebugTags(text: string): string {
  let cleaned = text;
  for (const re of DEBUG_TAG_PATTERNS) {
    cleaned = cleaned.replace(re, '');
  }
  return cleaned.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}

export function sanitizeBoardAnnotations(
  annotations: BoardAnnotations | null | undefined,
  forbiddenMovesUci: string[],
  hintLevel: HintLevel,
  fen?: string,
): BoardAnnotations | null {
  if (!annotations) return null;

  const forbiddenPairs = new Set(
    forbiddenMovesUci
      .filter(m => m.length >= 4)
      .map(m => m.slice(0, 4).toLowerCase()),
  );

  const safeArrows: AttackArrow[] = (annotations.attackArrows ?? []).filter(
    arrow => !forbiddenPairs.has(`${arrow.from}${arrow.to}`.toLowerCase()),
  );

  let candidatePieceSquare: string | null = annotations.candidatePieceSquare ?? null;
  if (hintLevel < 3) {
    candidatePieceSquare = null;
  } else if (candidatePieceSquare && fen) {
    const chess = parseChessFen(fen);
    if (!chess) {
      candidatePieceSquare = null;
    } else {
      const piece = chess.get(candidatePieceSquare as ChessJsSquare);
      if (!piece || piece.color !== chess.turn()) {
        candidatePieceSquare = null;
      }
    }
  }

  return {
    warningSquares: [...(annotations.warningSquares ?? [])],
    highlightZones: [...(annotations.highlightZones ?? [])],
    attackArrows: safeArrows,
    candidatePieceSquare,
    refutationMoveUci: annotations.refutationMoveUci ?? null,
    refutationSan: annotations.refutationSan ?? null,
  };
}

/**
 * Zero-Leak Invariant Mapper:
 * Explicitly constructs StudentPuzzleView with safe metadata only.
 * NEVER includes solutionMovesUci, solutionSan, or tacticalMotifNotes.
 */
export function toStudentPuzzleView(
  puzzle: ChessPuzzleRecord,
  skill?: Pick<ChessSkillRecord, 'titleVi' | 'titleEn' | 'chapterNumber'>,
  prerequisiteSkillIds: string[] = [],
): StudentPuzzleView {
  return {
    id: puzzle.id,
    slug: puzzle.slug,
    skillId: puzzle.skillId,
    skillTitleVi: skill?.titleVi ?? puzzle.skillId,
    skillTitleEn: skill?.titleEn ?? puzzle.skillId,
    chapterNumber: skill?.chapterNumber ?? 1,
    difficulty: puzzle.difficulty,
    titleVi: puzzle.titleVi,
    titleEn: puzzle.titleEn,
    promptVi: puzzle.promptVi,
    promptEn: puzzle.promptEn,
    fen: puzzle.fen,
    sideToMove: puzzle.sideToMove,
    prerequisiteSkillIds: [...prerequisiteSkillIds],
    isCustom: puzzle.isCustom,
  };
}

export function toCoachPuzzleView(
  puzzle: ChessPuzzleRecord,
  skill?: Pick<ChessSkillRecord, 'titleVi' | 'titleEn' | 'chapterNumber'>,
  prerequisiteSkillIds: string[] = [],
): CoachPuzzleView {
  return {
    ...toStudentPuzzleView(puzzle, skill, prerequisiteSkillIds),
    solutionMovesUci: [...puzzle.solutionMovesUci],
    solutionSan: [...puzzle.solutionSan],
    tacticalMotifNotes: puzzle.tacticalMotifNotes,
    createdAt: puzzle.createdAt.toISOString(),
    updatedAt: puzzle.updatedAt.toISOString(),
  };
}

export function toStudentChessTurnDto(
  turn: ChessTurnRecord,
  misconceptionMap: Map<string, ChessMisconceptionRecord>,
  forbiddenMovesUci: string[] = [],
): ChessTurn {
  const misc = turn.misconceptionCode ? misconceptionMap.get(turn.misconceptionCode) : undefined;
  const rawMiscTitle = misc ? (turn.language === 'en' ? misc.titleEn : misc.titleVi) : null;
  const hintLevel = turn.hintLevel ?? 1;
  return {
    id: turn.id,
    sessionId: turn.sessionId,
    turnIndex: turn.turnIndex,
    role: turn.role,
    content: turn.role === 'tutor' ? stripDebugTags(turn.content) : turn.content,
    language: turn.language,
    hintLevel: turn.hintLevel,
    moveUci: turn.moveUci,
    moveSan: turn.moveSan,
    fenAfter: turn.fenAfter,
    evalCp: turn.evalCp,
    moveQuality: turn.moveQuality,
    misconceptionCode: null,
    misconceptionTitle: rawMiscTitle ? stripDebugTags(rawMiscTitle) : null,
    boardAnnotations: sanitizeBoardAnnotations(turn.boardAnnotations, forbiddenMovesUci, hintLevel),
    bktTrace: null,
    guardrailAudit: null,
    agentPipelineTrace: [],
    detourTriggered: turn.detourTriggered,
    isSolved: turn.isSolved,
    createdAt: turn.createdAt.toISOString(),
  };
}

export function toCoachChessTurnDto(
  turn: ChessTurnRecord,
  misconceptionMap: Map<string, ChessMisconceptionRecord>,
): ChessTurn {
  const misc = turn.misconceptionCode ? misconceptionMap.get(turn.misconceptionCode) : undefined;
  return {
    id: turn.id,
    sessionId: turn.sessionId,
    turnIndex: turn.turnIndex,
    role: turn.role,
    content: turn.content,
    language: turn.language,
    hintLevel: turn.hintLevel,
    moveUci: turn.moveUci,
    moveSan: turn.moveSan,
    fenAfter: turn.fenAfter,
    evalCp: turn.evalCp,
    moveQuality: turn.moveQuality,
    misconceptionCode: turn.misconceptionCode,
    misconceptionTitle: misc ? (turn.language === 'en' ? misc.titleEn : misc.titleVi) : null,
    boardAnnotations: turn.boardAnnotations,
    bktTrace: turn.bktTrace,
    guardrailAudit: turn.guardrailAudit,
    agentPipelineTrace: turn.agentPipelineTrace,
    detourTriggered: turn.detourTriggered,
    isSolved: turn.isSolved,
    createdAt: turn.createdAt.toISOString(),
  };
}

export function toChessSessionView(input: {
  session: ChessSessionRecord;
  puzzle: ChessPuzzleRecord | null;
  skill?: Pick<ChessSkillRecord, 'titleVi' | 'titleEn' | 'chapterNumber'>;
  prerequisiteSkillIds: string[];
  turns: ChessTurnRecord[];
  misconceptions: Map<string, ChessMisconceptionRecord>;
  activeMastery: Record<string, number>;
  audience?: 'student' | 'coach';
}): ChessSessionView {
  const audience = input.audience ?? 'student';
  const forbiddenMoves = input.puzzle?.solutionMovesUci ?? [];
  const latestAnnotations = sanitizeBoardAnnotations(
    input.session.latestAnnotations,
    forbiddenMoves,
    input.session.currentHintLevel,
    input.session.currentFen,
  );

  return {
    id: input.session.id,
    accountId: input.session.accountId,
    mode: input.session.mode,
    botElo: input.session.botElo,
    playerColor: input.session.playerColor,
    skillId: input.session.skillId,
    puzzle:
      input.session.mode === 'practice_game' || !input.puzzle
        ? null
        : toStudentPuzzleView(input.puzzle, input.skill, input.prerequisiteSkillIds),
    currentFen: input.session.currentFen,
    moveIndex: input.session.moveIndex,
    pgnMoves: [...input.session.pgnMoves],
    scratchpadText: input.session.scratchpadText,
    status: input.session.status,
    language: input.session.language,
    currentHintLevel: input.session.currentHintLevel,
    parentSessionId: input.session.parentSessionId,
    detourSkillId: input.session.detourSkillId,
    turnCount: input.session.turnCount,
    solvedAt: input.session.solvedAt ? input.session.solvedAt.toISOString() : null,
    turns: input.turns.map(t =>
      audience === 'coach'
        ? toCoachChessTurnDto(t, input.misconceptions)
        : toStudentChessTurnDto(t, input.misconceptions, forbiddenMoves),
    ),
    activeMastery: { ...input.activeMastery },
    latestAnnotations,
    createdAt: input.session.createdAt.toISOString(),
    updatedAt: input.session.updatedAt.toISOString(),
  };
}

export function toLearnerProfileDto(record: ChessLearnerProfileRecord): LearnerProfile {
  return {
    accountId: record.accountId,
    onboardingCompleted: record.onboardingCompleted,
    goalTrack: record.goalTrack,
    dailyGoalPuzzles: record.dailyGoalPuzzles,
    streak: record.streak,
    estimatedElo: record.estimatedElo,
    preferredLanguage: record.preferredLanguage,
    lastActiveDate: record.lastActiveDate,
  };
}

export function toHitlNoteDto(note: ChessHitlNoteRecord, instructorEmail: string): HitlNote {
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
  const match = local.match(/^learner0?(\d+)$/i);
  if (match) return `Learner ${match[1]}`;
  return local.replace(/[._-]+/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
}
