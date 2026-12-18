import { describe, expect, it } from 'vitest';
import {
  bktMathTraceSchema,
  credentialsSchema,
  dateTimeSchema,
  demoLoginSchema,
  guardrailAuditSchema,
  idSchema,
  runBenchmarkSchema,
  socraticStreamEventSchema,
  studentProblemViewSchema,
  utcDateTimeSchema,
} from '@pyneath/contracts';

describe('VIN-02 Socratic contracts', () => {
  it('enforces Zero-Leak invariant on studentProblemViewSchema (rejects canonicalAnswer/solutionSteps)', () => {
    const safeProblem = {
      id: 'prob-1',
      slug: 'linear-eq-1',
      conceptId: 'alg_linear_eq',
      conceptTitleVi: 'Phương trình bậc nhất',
      conceptTitleEn: 'Linear Equations',
      difficulty: 'foundational' as const,
      titleVi: 'Giải phương trình bậc nhất',
      titleEn: 'Solve linear equation',
      promptVi: 'Giải $2x - 5 = 3(x - 1)$',
      promptEn: 'Solve $2x - 5 = 3(x - 1)$',
      prerequisiteConceptIds: [],
      isCustom: false,
    };
    expect(studentProblemViewSchema.safeParse(safeProblem).success).toBe(true);
    expect(
      studentProblemViewSchema.safeParse({
        ...safeProblem,
        canonicalAnswer: '-2',
      }).success,
    ).toBe(false);
    expect(
      studentProblemViewSchema.safeParse({
        ...safeProblem,
        solutionSteps: ['2x - 5 = 3x - 3'],
      }).success,
    ).toBe(false);
  });

  it('validates BKT trace, Guardrail audit, SSE stream events, demoLogin, and benchmark requests', () => {
    expect(demoLoginSchema.safeParse({ role: 'student' }).success).toBe(true);
    expect(demoLoginSchema.safeParse({ role: 'instructor' }).success).toBe(true);
    expect(demoLoginSchema.safeParse({ role: 'admin' }).success).toBe(false);

    expect(
      bktMathTraceSchema.safeParse({
        conceptId: 'calc_chain_rule',
        conceptTitle: 'Chain Rule',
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
        sympyChecked: true,
      }).success,
    ).toBe(true);

    expect(
      socraticStreamEventSchema.safeParse({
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
