import { describe, expect, it } from 'vitest';
import {
  bktMathTraceSchema,
  boardAnnotationsSchema,
  chessStreamEventSchema,
  credentialsSchema,
  dateTimeSchema,
  demoLoginSchema,
  guardrailAuditSchema,
  idSchema,
  runBenchmarkSchema,
  studentPuzzleViewSchema,
  utcDateTimeSchema,
} from '@pyneath/contracts';

describe('Pyneath Chess Socratic contracts', () => {
  it('enforces Zero-Leak invariant on studentPuzzleViewSchema (rejects solutionMovesUci/solutionSan/tacticalMotifNotes)', () => {
    const safePuzzle = {
      id: 'puz-1',
      slug: 'back-rank-mate-1',
      skillId: 'chess_back_rank_mate',
      skillTitleVi: 'Chiếu hết hàng cuối',
      skillTitleEn: 'Back Rank Mate',
      chapterNumber: 1,
      difficulty: 'foundational' as const,
      titleVi: 'Chiếu hết hàng cuối bằng Xe',
      titleEn: 'Back Rank Rook Mate',
      promptVi: 'Tìm nước chiếu hết cho Trắng trong 1 nước.',
      promptEn: 'Find mate in one for White.',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      sideToMove: 'w' as const,
      prerequisiteSkillIds: ['chess_mate_in_one'],
      isCustom: false,
    };

    expect(studentPuzzleViewSchema.safeParse(safePuzzle).success).toBe(true);
    expect(
      studentPuzzleViewSchema.safeParse({
        ...safePuzzle,
        solutionMovesUci: ['d1d8'],
      }).success,
    ).toBe(false);
    expect(
      studentPuzzleViewSchema.safeParse({
        ...safePuzzle,
        solutionSan: ['Rd8#'],
      }).success,
    ).toBe(false);
    expect(
      studentPuzzleViewSchema.safeParse({
        ...safePuzzle,
        tacticalMotifNotes: 'Back rank mate',
      }).success,
    ).toBe(false);
  });

  it('validates BKT trace, BoardAnnotations, Guardrail audit, SSE stream events, demoLogin, and benchmark requests', () => {
    expect(demoLoginSchema.safeParse({ role: 'student' }).success).toBe(true);
    expect(demoLoginSchema.safeParse({ role: 'instructor' }).success).toBe(true);
    expect(demoLoginSchema.safeParse({ role: 'admin' }).success).toBe(false);

    expect(
      boardAnnotationsSchema.safeParse({
        warningSquares: ['f7'],
        highlightZones: ['c4', 'f3'],
        attackArrows: [{ from: 'c4', to: 'f7', tone: 'focus' }],
        candidatePieceSquare: 'f3',
        refutationMoveUci: null,
        refutationSan: null,
      }).success,
    ).toBe(true);

    expect(
      bktMathTraceSchema.safeParse({
        skillId: 'chess_knight_fork',
        skillTitle: 'Đòn chĩa Mã',
        isCorrect: true,
        hintLevelUsed: 2,
        hintDiscount: 0.75,
        effectivePT: 0.15,
        priorMastery: 0.42,
        posteriorEvidence: 0.71,
        updatedMastery: 0.76,
        formulaSteps: ['P(L_t) = 0.76'],
        zpdStatusBefore: 'needs_remediation',
        zpdStatusAfter: 'zpd_ready',
        params: { pL0: 0.25, pT: 0.2, pG: 0.15, pS: 0.1 },
      }).success,
    ).toBe(true);

    expect(
      guardrailAuditSchema.safeParse({
        status: 'blocked_injection',
        injectionDetected: true,
        injectionPatterns: ['ignore previous instructions'],
        leakDetected: false,
        leakReasons: [],
        rewriteAttempts: 0,
        earnedConfirmation: false,
        chessRulesChecked: true,
      }).success,
    ).toBe(true);

    expect(
      chessStreamEventSchema.safeParse({
        type: 'stage',
        stage: 'guardrail_verifier',
        status: 'completed',
        label: 'Guardrail verified',
      }).success,
    ).toBe(true);

    expect(runBenchmarkSchema.safeParse({ mode: 'offline', maxItems: 40 }).success).toBe(true);
  });
});

describe('Zod 4 wire compatibility', () => {
  it('preserves UUID formats accepted before the upgrade', () => {
    for (const id of ['12345678-1234-1234-1234-123456789abc', '00000000-0000-0000-0000-000000000000', 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF']) {
      expect(idSchema.safeParse(id).success).toBe(true);
    }
    for (const id of ['not-an-id', '12345678-1234-1234-1234-123456789abg', '12345678123412341234123456789abc']) {
      expect(idSchema.safeParse(id).success).toBe(false);
    }
  });
  it('preserves datetime precision and offset syntax while validating dates', () => {
    for (const time of ['2026-11-02T10:20Z', '2026-11-02T10:20:30+0700', '2024-02-29T23:59:59.123456-07:00']) {
      expect(dateTimeSchema.safeParse(time).success).toBe(true);
    }
    for (const time of ['2026-02-29T10:20Z', '2026-11-31T10:20Z', '2026-11-02T24:00Z', '2026-11-02T10:20', '2026-11-02T10:60Z']) {
      expect(dateTimeSchema.safeParse(time).success).toBe(false);
    }
    expect(utcDateTimeSchema.safeParse('2026-11-02T10:20Z').success).toBe(true);
    expect(utcDateTimeSchema.safeParse('2026-11-02T10:20+0700').success).toBe(false);
  });
  it('keeps email normalization, password bounds and strict input objects', () => {
    expect(credentialsSchema.parse({ email: '  Example@EXAMPLE.COM  ', password: 'x'.repeat(12) }).email).toBe('example@example.com');
    for (const password of ['x'.repeat(11), 'x'.repeat(65)]) expect(credentialsSchema.safeParse({ email: 'a@example.com', password }).success).toBe(false);
    expect(credentialsSchema.safeParse({ email: 'a@example.com', password: 'x'.repeat(12), admin: true }).success).toBe(false);
    expect(credentialsSchema.safeParse({ email: 'a..b@example.com', password: 'x'.repeat(12) }).success).toBe(false);
  });
});
