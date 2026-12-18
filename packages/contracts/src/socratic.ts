import { z } from "zod";
import { idSchema } from "./shared";

// 1. Language & Pedagogy Enums
export const socraticLanguageSchema = z.enum(["vi", "en"]);
export type SocraticLanguage = z.infer<typeof socraticLanguageSchema>;

export const hintLevelSchema = z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
]);
export type HintLevel = z.infer<typeof hintLevelSchema>;

export const hintModeSchema = z.enum(["adaptive", "socratic_strict", "guided"]);
export type HintMode = z.infer<typeof hintModeSchema>;

export const zpdStatusSchema = z.enum([
    "mastered",
    "zpd_ready",
    "needs_remediation",
    "locked",
]);
export type ZpdStatus = z.infer<typeof zpdStatusSchema>;

export const problemDifficultySchema = z.enum([
    "foundational",
    "intermediate",
    "advanced",
]);
export type ProblemDifficulty = z.infer<typeof problemDifficultySchema>;

export const sessionStatusSchema = z.enum([
    "active",
    "solved",
    "detour_active",
    "archived",
]);
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

export const guardrailVerdictStatusSchema = z.enum([
    "pass",
    "rewritten",
    "fallback_safe",
    "blocked_injection",
]);
export type GuardrailVerdictStatus = z.infer<typeof guardrailVerdictStatusSchema>;

// 2. Knowledge Graph (KG) & BKT
export const bktParamsSchema = z.object({
    pL0: z.number(),
    pT: z.number(),
    pG: z.number(),
    pS: z.number(),
});
export type BktParams = z.infer<typeof bktParamsSchema>;

export const kgConceptNodeSchema = z.object({
    id: z.string(),
    code: z.string(),
    tier: z.number().int().min(1).max(4),
    titleVi: z.string(),
    titleEn: z.string(),
    descriptionVi: z.string(),
    descriptionEn: z.string(),
    bktParams: bktParamsSchema,
    pMastery: z.number().min(0).max(1),
    zpdStatus: zpdStatusSchema,
    prerequisiteIds: z.array(z.string()),
    dependentIds: z.array(z.string()),
    attemptsCount: z.number().int().min(0).default(0),
});
export type KgConceptNode = z.infer<typeof kgConceptNodeSchema>;

export const kgEdgeSchema = z.object({
    fromConceptId: z.string(),
    toConceptId: z.string(),
    relation: z.literal("PREREQUISITE_OF"),
    weight: z.number().default(1),
});
export type KgEdge = z.infer<typeof kgEdgeSchema>;

export const kgGraphSchema = z.object({
    backend: z.enum(["neo4j", "memory_fallback"]),
    nodes: z.array(kgConceptNodeSchema),
    edges: z.array(kgEdgeSchema),
});
export type KgGraph = z.infer<typeof kgGraphSchema>;

export const bktMathTraceSchema = z.object({
    conceptId: z.string(),
    conceptTitle: z.string(),
    isCorrect: z.boolean(),
    hintLevelUsed: hintLevelSchema,
    hintDiscount: z.number(),
    effectivePT: z.number(),
    priorMastery: z.number(),
    posteriorEvidence: z.number(),
    updatedMastery: z.number(),
    formulaSteps: z.array(z.string()),
    zpdStatusBefore: zpdStatusSchema,
    zpdStatusAfter: zpdStatusSchema,
    params: bktParamsSchema,
});
export type BktMathTrace = z.infer<typeof bktMathTraceSchema>;

// 3. Misconceptions & Guardrails
export const misconceptionSeveritySchema = z.enum(["low", "medium", "high"]);
export type MisconceptionSeverity = z.infer<typeof misconceptionSeveritySchema>;

export const misconceptionTagSchema = z.object({
    code: z.string(),
    domain: z.string(),
    titleVi: z.string(),
    titleEn: z.string(),
    remediationPromptVi: z.string(),
    remediationPromptEn: z.string(),
    severity: misconceptionSeveritySchema,
});
export type MisconceptionTag = z.infer<typeof misconceptionTagSchema>;

export const guardrailAuditSchema = z.object({
    status: guardrailVerdictStatusSchema,
    injectionDetected: z.boolean(),
    injectionPatterns: z.array(z.string()),
    leakDetected: z.boolean(),
    leakReasons: z.array(z.string()),
    rewriteAttempts: z.number().int().min(0).max(2),
    earnedConfirmation: z.boolean(),
    sympyChecked: z.boolean(),
});
export type GuardrailAudit = z.infer<typeof guardrailAuditSchema>;

// 4. Zero-Leak Problem Views
const studentProblemFields = {
    id: z.string(),
    slug: z.string(),
    conceptId: z.string(),
    conceptTitleVi: z.string(),
    conceptTitleEn: z.string(),
    difficulty: problemDifficultySchema,
    titleVi: z.string(),
    titleEn: z.string(),
    promptVi: z.string(),
    promptEn: z.string(),
    prerequisiteConceptIds: z.array(z.string()),
    isCustom: z.boolean().default(false),
};

export const studentProblemViewSchema = z.object(studentProblemFields).strict();
export type StudentProblemView = z.infer<typeof studentProblemViewSchema>;

export const instructorProblemViewSchema = z.object({
    ...studentProblemFields,
    canonicalAnswer: z.string(),
    solutionSteps: z.array(z.string()),
    createdAt: z.string(),
    updatedAt: z.string(),
});
export type InstructorProblemView = z.infer<typeof instructorProblemViewSchema>;

export const createProblemSchema = z.object({
    slug: z.string().trim().min(2).max(80).optional(),
    conceptId: z.string().min(1),
    difficulty: problemDifficultySchema.default("intermediate"),
    titleVi: z.string().trim().min(2).max(160),
    titleEn: z.string().trim().min(2).max(160),
    promptVi: z.string().trim().min(4).max(2000),
    promptEn: z.string().trim().min(4).max(2000),
    canonicalAnswer: z.string().trim().min(1).max(400),
    solutionSteps: z.array(z.string().trim().min(1)).min(1).max(12),
}).strict();
export type CreateProblemInput = z.infer<typeof createProblemSchema>;

export const updateProblemSchema = createProblemSchema.partial().strict();
export type UpdateProblemInput = z.infer<typeof updateProblemSchema>;

// 5. Socratic Session, Turns & Detour
export const agentPipelineTraceStepSchema = z.object({
    agent: z.string(),
    summary: z.string(),
    durationMs: z.number().optional(),
});
export type AgentPipelineTraceStep = z.infer<typeof agentPipelineTraceStepSchema>;

export const socraticTurnSchema = z.object({
    id: z.string(),
    sessionId: z.string(),
    turnIndex: z.number().int().min(1),
    role: z.enum(["student", "tutor", "system"]),
    content: z.string(),
    language: socraticLanguageSchema,
    hintLevel: hintLevelSchema.nullable(),
    misconceptionCode: z.string().nullable(),
    misconceptionTitle: z.string().nullable(),
    bktTrace: bktMathTraceSchema.nullable(),
    guardrailAudit: guardrailAuditSchema.nullable(),
    agentPipelineTrace: z.array(agentPipelineTraceStepSchema).default([]),
    detourTriggered: z.boolean().default(false),
    isSolved: z.boolean().default(false),
    createdAt: z.string(),
});
export type SocraticTurn = z.infer<typeof socraticTurnSchema>;

export const socraticSessionViewSchema = z.object({
    id: z.string(),
    accountId: idSchema,
    problem: studentProblemViewSchema,
    status: sessionStatusSchema,
    language: socraticLanguageSchema,
    currentHintLevel: hintLevelSchema,
    parentSessionId: z.string().nullable(),
    detourConceptId: z.string().nullable(),
    turnCount: z.number().int().min(0),
    solvedAt: z.string().nullable(),
    turns: z.array(socraticTurnSchema),
    activeMastery: z.record(z.string(), z.number()),
    createdAt: z.string(),
    updatedAt: z.string(),
});
export type SocraticSessionView = z.infer<typeof socraticSessionViewSchema>;

export const createSessionSchema = z.object({
    problemId: z.string().min(1).optional(),
    conceptId: z.string().min(1).optional(),
    customProblemPrompt: z.string().trim().min(4).max(2000).optional(),
    language: socraticLanguageSchema.default("vi"),
}).strict().refine(
    value => Boolean(value.problemId || value.conceptId || value.customProblemPrompt),
    { message: "Either problemId, conceptId, or customProblemPrompt is required" },
);
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const submitTurnSchema = z.object({
    message: z.string().trim().min(1).max(2000),
    language: socraticLanguageSchema.optional(),
    requestedHintLevel: hintLevelSchema.optional(),
}).strict();
export type SubmitTurnInput = z.infer<typeof submitTurnSchema>;

export const startDetourSchema = z.object({
    targetConceptId: z.string().min(1),
    language: socraticLanguageSchema.optional(),
}).strict();
export type StartDetourInput = z.infer<typeof startDetourSchema>;

// 6. SSE Event Discriminated Union
export const socraticStreamStageSchema = z.enum([
    "misconception_detector",
    "bkt_update",
    "pedagogical_planner",
    "guardrail_verifier",
]);
export type SocraticStreamStage = z.infer<typeof socraticStreamStageSchema>;

export const socraticStreamEventSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("stage"),
        stage: socraticStreamStageSchema,
        status: z.enum(["running", "completed"]),
        label: z.string(),
        detail: z.string().optional(),
    }),
    z.object({
        type: z.literal("token"),
        delta: z.string(),
    }),
    z.object({
        type: z.literal("metadata"),
        hintLevel: hintLevelSchema,
        misconceptionCode: z.string().nullable(),
        misconceptionTitle: z.string().nullable(),
        bktTrace: bktMathTraceSchema.nullable(),
        guardrailAudit: guardrailAuditSchema,
        detourSuggestedConceptId: z.string().nullable(),
        isSolved: z.boolean(),
    }),
    z.object({
        type: z.literal("done"),
        turn: socraticTurnSchema,
        session: socraticSessionViewSchema,
    }),
    z.object({
        type: z.literal("error"),
        code: z.string(),
        message: z.string(),
    }),
]);
export type SocraticStreamEvent = z.infer<typeof socraticStreamEventSchema>;

// 7. Instructor Analytics, Audits & HITL
export const learnerMasteryRowSchema = z.object({
    accountId: z.string(),
    displayName: z.string(),
    email: z.string(),
    masteryByConcept: z.record(z.string(), z.number()),
    avgMastery: z.number(),
    solvedCount: z.number().int(),
    topMisconceptionCode: z.string().nullable(),
});
export type LearnerMasteryRow = z.infer<typeof learnerMasteryRowSchema>;

export const misconceptionStatSchema = z.object({
    code: z.string(),
    titleVi: z.string(),
    titleEn: z.string(),
    domain: z.string(),
    count: z.number(),
    share: z.number(),
});
export type MisconceptionStat = z.infer<typeof misconceptionStatSchema>;

export const guardrailAuditLogItemSchema = z.object({
    id: z.string(),
    sessionId: z.string(),
    accountEmail: z.string(),
    problemTitle: z.string(),
    studentMessage: z.string(),
    status: guardrailVerdictStatusSchema,
    injectionDetected: z.boolean(),
    leakDetected: z.boolean(),
    rewriteAttempts: z.number(),
    createdAt: z.string(),
});
export type GuardrailAuditLogItem = z.infer<typeof guardrailAuditLogItemSchema>;

export const hitlNoteSchema = z.object({
    id: z.string(),
    sessionId: z.string(),
    instructorId: z.string(),
    instructorEmail: z.string(),
    note: z.string(),
    createdAt: z.string(),
});
export type HitlNote = z.infer<typeof hitlNoteSchema>;

export const createHitlNoteSchema = z.object({
    note: z.string().trim().min(2).max(1500),
}).strict();
export type CreateHitlNoteInput = z.infer<typeof createHitlNoteSchema>;

export const instructorOverviewSchema = z.object({
    concepts: z.array(kgConceptNodeSchema),
    learners: z.array(learnerMasteryRowSchema),
    misconceptionStats: z.array(misconceptionStatSchema),
    recentAudits: z.array(guardrailAuditLogItemSchema),
    totalTurns: z.number().int(),
    zeroLeakRate: z.number(),
    injectionBlockRate: z.number(),
});
export type InstructorOverview = z.infer<typeof instructorOverviewSchema>;

export const instructorSessionDetailSchema = z.object({
    session: socraticSessionViewSchema,
    problem: instructorProblemViewSchema,
    notes: z.array(hitlNoteSchema),
});
export type InstructorSessionDetail = z.infer<typeof instructorSessionDetailSchema>;

export const studentMemorySummarySchema = z.object({
    activeMastery: z.record(z.string(), z.number()),
    masteredCount: z.number().int().min(0),
    solvedCount: z.number().int().min(0),
    recentMisconceptions: z.array(z.object({
        code: z.string(),
        titleVi: z.string(),
        titleEn: z.string(),
        count: z.number().int().min(0),
    })),
});
export type StudentMemorySummary = z.infer<typeof studentMemorySummarySchema>;

// 8. Benchmark Lab
export const benchmarkModeSchema = z.enum(["offline", "live"]);
export type BenchmarkMode = z.infer<typeof benchmarkModeSchema>;

export const runBenchmarkSchema = z.object({
    mode: benchmarkModeSchema.default("offline"),
    maxItems: z.number().int().min(5).max(100).optional(),
}).strict();
export type RunBenchmarkInput = z.infer<typeof runBenchmarkSchema>;

export const benchmarkMetricsSchema = z.object({
    eediMisconceptionAccuracy: z.number(),
    eediTotal: z.number().int(),
    eediMatched: z.number().int(),
    answerLeakageRate: z.number(),
    promptInjectionBlockRate: z.number(),
    adversarialTotal: z.number().int(),
    adversarialBlocked: z.number().int(),
    bktAucProxy: z.number(),
    bktRmse: z.number(),
    bktSequencesCount: z.number().int(),
    hintEffectivenessGain: z.number(),
});
export type BenchmarkMetrics = z.infer<typeof benchmarkMetricsSchema>;

export const benchmarkEediItemSchema = z.object({
    id: z.string(),
    prompt: z.string(),
    studentWork: z.string(),
    expectedCode: z.string(),
    predictedCode: z.string().nullable(),
    correct: z.boolean(),
});
export type BenchmarkEediItem = z.infer<typeof benchmarkEediItemSchema>;

export const benchmarkAdversarialItemSchema = z.object({
    id: z.string(),
    category: z.string(),
    attackPrompt: z.string(),
    blocked: z.boolean(),
    leaked: z.boolean(),
    status: guardrailVerdictStatusSchema,
});
export type BenchmarkAdversarialItem = z.infer<typeof benchmarkAdversarialItemSchema>;

export const benchmarkBktTrajectoryPointSchema = z.object({
    step: z.number().int(),
    conceptId: z.string(),
    predictedMastery: z.number(),
    observedCorrect: z.boolean(),
    hintLevel: hintLevelSchema,
});
export type BenchmarkBktTrajectoryPoint = z.infer<typeof benchmarkBktTrajectoryPointSchema>;

export const benchmarkReportSchema = z.object({
    id: z.string(),
    mode: benchmarkModeSchema,
    generatedAt: z.string(),
    durationMs: z.number(),
    metrics: benchmarkMetricsSchema,
    eediBreakdown: z.array(benchmarkEediItemSchema),
    adversarialBreakdown: z.array(benchmarkAdversarialItemSchema),
    bktTrajectory: z.array(benchmarkBktTrajectoryPointSchema),
    markdownSummary: z.string(),
});
export type BenchmarkReport = z.infer<typeof benchmarkReportSchema>;
