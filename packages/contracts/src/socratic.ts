import { z } from "zod";
import { idSchema } from "./shared";

// 1. Language, Chess Primitives & Pedagogy Enums
export const DEFAULT_STARTING_FEN =
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const chessLanguageSchema = z.enum(["vi", "en"]);
export type ChessLanguage = z.infer<typeof chessLanguageSchema>;

// Alias preserved for shared preferences compatibility
export const socraticLanguageSchema = chessLanguageSchema;
export type SocraticLanguage = ChessLanguage;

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

export const puzzleDifficultySchema = z.enum([
    "foundational",
    "intermediate",
    "advanced",
]);
export type PuzzleDifficulty = z.infer<typeof puzzleDifficultySchema>;

export const problemDifficultySchema = puzzleDifficultySchema;
export type ProblemDifficulty = PuzzleDifficulty;

export const sessionModeSchema = z.enum([
    "puzzle",
    "practice_game",
    "custom_fen",
]);
export type SessionMode = z.infer<typeof sessionModeSchema>;

export const botEloSchema = z.union([
    z.literal(600),
    z.literal(1000),
    z.literal(1400),
]);
export type BotElo = z.infer<typeof botEloSchema>;

export const playerColorSchema = z.enum(["w", "b"]);
export type PlayerColor = z.infer<typeof playerColorSchema>;

export const moveQualitySchema = z.enum([
    "best",
    "good",
    "inaccuracy",
    "mistake",
    "blunder",
]);
export type MoveQuality = z.infer<typeof moveQualitySchema>;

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

export const squareSchema = z.string().regex(/^[a-h][1-8]$/);
export type Square = z.infer<typeof squareSchema>;

export const uciMoveSchema = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
export type UciMove = z.infer<typeof uciMoveSchema>;

// 2. 16-Skill 4-Chapter Chess Knowledge Graph (KG) & BKT
export const CHESS_SKILL_IDS = [
    "chess_hanging_piece",
    "chess_mate_in_one",
    "chess_back_rank_mate",
    "chess_stalemate_trap",
    "chess_knight_fork",
    "chess_queen_double_attack",
    "chess_absolute_pin",
    "chess_skewer_discovered",
    "chess_center_development",
    "chess_king_safety_castling",
    "chess_remove_defender",
    "chess_deflection_decoy",
    "chess_passed_pawn_promotion",
    "chess_king_opposition",
    "chess_mate_in_two",
    "chess_tactical_sacrifice",
] as const;

export const chessSkillIdSchema = z.enum(CHESS_SKILL_IDS);
export type ChessSkillId = z.infer<typeof chessSkillIdSchema>;

export interface ChessSkillCatalogEntry {
    id: ChessSkillId;
    code: string;
    tier: 1 | 2 | 3 | 4;
    chapterNumber: 1 | 2 | 3 | 4;
    chapterTitleVi: string;
    chapterTitleEn: string;
    titleVi: string;
    titleEn: string;
    prerequisiteIds: ChessSkillId[];
}

export const CHESS_SKILL_CATALOG: readonly ChessSkillCatalogEntry[] = [
    // Chapter 1 (tier 1): An toàn quân & Chiếu hết
    {
        id: "chess_hanging_piece",
        code: "CHESS-SK-01",
        tier: 1,
        chapterNumber: 1,
        chapterTitleVi: "An toàn quân & Chiếu hết",
        chapterTitleEn: "Piece Safety & Checkmate",
        titleVi: "Bắt quân không được bảo vệ & Tránh treo quân",
        titleEn: "Hanging Pieces & Piece Safety",
        prerequisiteIds: [],
    },
    {
        id: "chess_mate_in_one",
        code: "CHESS-SK-02",
        tier: 1,
        chapterNumber: 1,
        chapterTitleVi: "An toàn quân & Chiếu hết",
        chapterTitleEn: "Piece Safety & Checkmate",
        titleVi: "Chiếu hết trong 1 nước",
        titleEn: "Mate in One",
        prerequisiteIds: ["chess_hanging_piece"],
    },
    {
        id: "chess_back_rank_mate",
        code: "CHESS-SK-03",
        tier: 1,
        chapterNumber: 1,
        chapterTitleVi: "An toàn quân & Chiếu hết",
        chapterTitleEn: "Piece Safety & Checkmate",
        titleVi: "Chiếu hết hàng cuối",
        titleEn: "Back Rank Mate",
        prerequisiteIds: ["chess_mate_in_one"],
    },
    {
        id: "chess_stalemate_trap",
        code: "CHESS-SK-04",
        tier: 1,
        chapterNumber: 1,
        chapterTitleVi: "An toàn quân & Chiếu hết",
        chapterTitleEn: "Piece Safety & Checkmate",
        titleVi: "Tránh bẫy hòa pat & Nước ép",
        titleEn: "Stalemate Traps & Zugzwang",
        prerequisiteIds: ["chess_mate_in_one"],
    },
    // Chapter 2 (tier 2): Đòn chiến thuật cơ bản
    {
        id: "chess_knight_fork",
        code: "CHESS-SK-05",
        tier: 2,
        chapterNumber: 2,
        chapterTitleVi: "Đòn chiến thuật cơ bản",
        chapterTitleEn: "Basic Tactical Motifs",
        titleVi: "Đòn chĩa Mã",
        titleEn: "Knight Fork",
        prerequisiteIds: ["chess_hanging_piece"],
    },
    {
        id: "chess_queen_double_attack",
        code: "CHESS-SK-06",
        tier: 2,
        chapterNumber: 2,
        chapterTitleVi: "Đòn chiến thuật cơ bản",
        chapterTitleEn: "Basic Tactical Motifs",
        titleVi: "Đòn tấn công đôi của Hậu",
        titleEn: "Queen Double Attack",
        prerequisiteIds: ["chess_hanging_piece", "chess_mate_in_one"],
    },
    {
        id: "chess_absolute_pin",
        code: "CHESS-SK-07",
        tier: 2,
        chapterNumber: 2,
        chapterTitleVi: "Đòn chiến thuật cơ bản",
        chapterTitleEn: "Basic Tactical Motifs",
        titleVi: "Đòn giằng tuyệt đối",
        titleEn: "Absolute Pin",
        prerequisiteIds: ["chess_knight_fork"],
    },
    {
        id: "chess_skewer_discovered",
        code: "CHESS-SK-08",
        tier: 2,
        chapterNumber: 2,
        chapterTitleVi: "Đòn chiến thuật cơ bản",
        chapterTitleEn: "Basic Tactical Motifs",
        titleVi: "Đòn xiên & Chiếu mở / Tấn công mở",
        titleEn: "Skewer & Discovered Attack",
        prerequisiteIds: ["chess_absolute_pin"],
    },
    // Chapter 3 (tier 3): Khai cuộc & Kiểm soát trung tâm
    {
        id: "chess_center_development",
        code: "CHESS-SK-09",
        tier: 3,
        chapterNumber: 3,
        chapterTitleVi: "Khai cuộc & Kiểm soát trung tâm",
        chapterTitleEn: "Opening & Center Control",
        titleVi: "Kiểm soát trung tâm & Phát triển quân",
        titleEn: "Center Control & Piece Development",
        prerequisiteIds: ["chess_hanging_piece"],
    },
    {
        id: "chess_king_safety_castling",
        code: "CHESS-SK-10",
        tier: 3,
        chapterNumber: 3,
        chapterTitleVi: "Khai cuộc & Kiểm soát trung tâm",
        chapterTitleEn: "Opening & Center Control",
        titleVi: "An toàn Vua & Nhập thành đúng lúc",
        titleEn: "King Safety & Timely Castling",
        prerequisiteIds: ["chess_center_development", "chess_back_rank_mate"],
    },
    {
        id: "chess_remove_defender",
        code: "CHESS-SK-11",
        tier: 3,
        chapterNumber: 3,
        chapterTitleVi: "Khai cuộc & Kiểm soát trung tâm",
        chapterTitleEn: "Opening & Center Control",
        titleVi: "Loại bỏ quân bảo vệ",
        titleEn: "Removing the Defender",
        prerequisiteIds: ["chess_knight_fork", "chess_absolute_pin"],
    },
    {
        id: "chess_deflection_decoy",
        code: "CHESS-SK-12",
        tier: 3,
        chapterNumber: 3,
        chapterTitleVi: "Khai cuộc & Kiểm soát trung tâm",
        chapterTitleEn: "Opening & Center Control",
        titleVi: "Đánh lạc hướng & Thu hút quân",
        titleEn: "Deflection & Decoy",
        prerequisiteIds: ["chess_remove_defender", "chess_skewer_discovered"],
    },
    // Chapter 4 (tier 4): Tàn cuộc & Tính biến sâu
    {
        id: "chess_passed_pawn_promotion",
        code: "CHESS-SK-13",
        tier: 4,
        chapterNumber: 4,
        chapterTitleVi: "Tàn cuộc & Tính biến sâu",
        chapterTitleEn: "Endgame & Deep Calculation",
        titleVi: "Tốt thông & Phong cấp",
        titleEn: "Passed Pawn & Promotion",
        prerequisiteIds: ["chess_stalemate_trap", "chess_remove_defender"],
    },
    {
        id: "chess_king_opposition",
        code: "CHESS-SK-14",
        tier: 4,
        chapterNumber: 4,
        chapterTitleVi: "Tàn cuộc & Tính biến sâu",
        chapterTitleEn: "Endgame & Deep Calculation",
        titleVi: "Đối vua trong tàn cuộc tốt",
        titleEn: "King Opposition in Pawn Endgames",
        prerequisiteIds: ["chess_passed_pawn_promotion"],
    },
    {
        id: "chess_mate_in_two",
        code: "CHESS-SK-15",
        tier: 4,
        chapterNumber: 4,
        chapterTitleVi: "Tàn cuộc & Tính biến sâu",
        chapterTitleEn: "Endgame & Deep Calculation",
        titleVi: "Chiếu hết trong 2 nước",
        titleEn: "Mate in Two",
        prerequisiteIds: ["chess_back_rank_mate", "chess_deflection_decoy"],
    },
    {
        id: "chess_tactical_sacrifice",
        code: "CHESS-SK-16",
        tier: 4,
        chapterNumber: 4,
        chapterTitleVi: "Tàn cuộc & Tính biến sâu",
        chapterTitleEn: "Endgame & Deep Calculation",
        titleVi: "Thí quân chiến thuật mở đường",
        titleEn: "Tactical Sacrifice",
        prerequisiteIds: ["chess_mate_in_two", "chess_king_safety_castling"],
    },
] as const;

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
    chapterNumber: z.number().int().min(1).max(4),
    chapterTitleVi: z.string(),
    chapterTitleEn: z.string(),
    titleVi: z.string(),
    titleEn: z.string(),
    descriptionVi: z.string(),
    descriptionEn: z.string(),
    bktParams: bktParamsSchema,
    targetMastery: z.number().min(0).max(1).default(0.85),
    pMastery: z.number().min(0).max(1),
    zpdStatus: zpdStatusSchema,
    prerequisiteIds: z.array(z.string()),
    dependentIds: z.array(z.string()),
    attemptsCount: z.number().int().min(0).default(0),
});
export type KgConceptNode = z.infer<typeof kgConceptNodeSchema>;

export const kgEdgeSchema = z.object({
    fromSkillId: z.string(),
    toSkillId: z.string(),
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
    skillId: z.string(),
    skillTitle: z.string(),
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
    skillId: z.string(),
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
    chessRulesChecked: z.boolean(),
});
export type GuardrailAudit = z.infer<typeof guardrailAuditSchema>;

// 4. Board Annotations & Zero-Leak Puzzle Views
export const attackArrowSchema = z
    .object({
        from: squareSchema,
        to: squareSchema,
        tone: z.enum(["danger", "focus"]),
    })
    .strict();
export type AttackArrow = z.infer<typeof attackArrowSchema>;

export const boardAnnotationsSchema = z
    .object({
        warningSquares: z.array(squareSchema).default([]),
        highlightZones: z.array(squareSchema).default([]),
        attackArrows: z.array(attackArrowSchema).default([]),
        candidatePieceSquare: squareSchema.nullable().default(null),
        refutationMoveUci: uciMoveSchema.nullable().default(null),
        refutationSan: z.string().nullable().default(null),
    })
    .strict();
export type BoardAnnotations = z.infer<typeof boardAnnotationsSchema>;

const studentPuzzleFields = {
    id: z.string(),
    slug: z.string(),
    skillId: z.string(),
    skillTitleVi: z.string(),
    skillTitleEn: z.string(),
    chapterNumber: z.number().int().min(1).max(4),
    difficulty: puzzleDifficultySchema,
    titleVi: z.string(),
    titleEn: z.string(),
    promptVi: z.string(),
    promptEn: z.string(),
    fen: z.string(),
    sideToMove: playerColorSchema,
    prerequisiteSkillIds: z.array(z.string()),
    isCustom: z.boolean().default(false),
};

export const studentPuzzleViewSchema = z.object(studentPuzzleFields).strict();
export type StudentPuzzleView = z.infer<typeof studentPuzzleViewSchema>;

export const coachPuzzleViewSchema = z.object({
    ...studentPuzzleFields,
    solutionMovesUci: z.array(uciMoveSchema).min(1),
    solutionSan: z.array(z.string()).min(1),
    tacticalMotifNotes: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
});
export type CoachPuzzleView = z.infer<typeof coachPuzzleViewSchema>;

export const createChessPuzzleSchema = z
    .object({
        slug: z.string().trim().min(2).max(80).optional(),
        skillId: z.string().min(1),
        difficulty: puzzleDifficultySchema.default("intermediate"),
        titleVi: z.string().trim().min(2).max(160),
        titleEn: z.string().trim().min(2).max(160),
        promptVi: z.string().trim().min(4).max(2000),
        promptEn: z.string().trim().min(4).max(2000),
        fen: z.string().trim().min(10).max(128),
        solutionMovesUci: z.array(uciMoveSchema).min(1).max(12),
        tacticalMotifNotes: z.string().trim().max(2000).default(""),
    })
    .strict();
export type CreateChessPuzzleInput = z.infer<typeof createChessPuzzleSchema>;

export const updateChessPuzzleSchema = createChessPuzzleSchema.partial().strict();
export type UpdateChessPuzzleInput = z.infer<typeof updateChessPuzzleSchema>;

// 5. Chess Sessions, Turns & Detour
export const agentPipelineTraceStepSchema = z.object({
    agent: z.string(),
    summary: z.string(),
    durationMs: z.number().optional(),
});
export type AgentPipelineTraceStep = z.infer<typeof agentPipelineTraceStepSchema>;

export const chessTurnSchema = z.object({
    id: z.string(),
    sessionId: z.string(),
    turnIndex: z.number().int().min(0),
    role: z.enum(["student", "tutor", "system"]),
    content: z.string(),
    language: chessLanguageSchema,
    hintLevel: hintLevelSchema.nullable(),
    moveUci: z.string().nullable(),
    moveSan: z.string().nullable(),
    fenAfter: z.string().nullable(),
    evalCp: z.number().nullable(),
    moveQuality: moveQualitySchema.nullable(),
    misconceptionCode: z.string().nullable(),
    misconceptionTitle: z.string().nullable(),
    boardAnnotations: boardAnnotationsSchema.nullable(),
    bktTrace: bktMathTraceSchema.nullable(),
    guardrailAudit: guardrailAuditSchema.nullable(),
    agentPipelineTrace: z.array(agentPipelineTraceStepSchema).default([]),
    detourTriggered: z.boolean().default(false),
    isSolved: z.boolean().default(false),
    createdAt: z.string(),
});
export type ChessTurn = z.infer<typeof chessTurnSchema>;

export const chessSessionViewSchema = z.object({
    id: z.string(),
    accountId: idSchema,
    mode: sessionModeSchema,
    botElo: botEloSchema.nullable(),
    playerColor: playerColorSchema,
    skillId: z.string().nullable(),
    puzzle: studentPuzzleViewSchema.nullable(),
    currentFen: z.string(),
    moveIndex: z.number().int().min(0),
    pgnMoves: z.array(z.string()),
    scratchpadText: z.string(),
    status: sessionStatusSchema,
    language: chessLanguageSchema,
    currentHintLevel: hintLevelSchema,
    parentSessionId: z.string().nullable(),
    detourSkillId: z.string().nullable(),
    turnCount: z.number().int().min(0),
    solvedAt: z.string().nullable(),
    turns: z.array(chessTurnSchema),
    activeMastery: z.record(z.string(), z.number()),
    latestAnnotations: boardAnnotationsSchema.nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
});
export type ChessSessionView = z.infer<typeof chessSessionViewSchema>;

export const createChessSessionSchema = z
    .object({
        mode: sessionModeSchema.default("puzzle"),
        puzzleId: z.string().min(1).optional(),
        skillId: z.string().min(1).optional(),
        botElo: botEloSchema.optional(),
        customFen: z.string().trim().min(10).max(128).optional(),
        playerColor: playerColorSchema.optional(),
        language: chessLanguageSchema.default("vi"),
    })
    .strict()
    .superRefine((value, ctx) => {
        if (value.mode === "puzzle" && !value.puzzleId && !value.skillId) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Either puzzleId or skillId is required for puzzle mode",
                path: ["puzzleId"],
            });
        }
        if (value.mode === "custom_fen" && !value.customFen) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "customFen is required for custom_fen mode",
                path: ["customFen"],
            });
        }
    });
export type CreateChessSessionInput = z.infer<typeof createChessSessionSchema>;

export const submitChessMoveSchema = z
    .object({
        from: squareSchema,
        to: squareSchema,
        promotion: z.enum(["q", "r", "b", "n"]).optional(),
        language: chessLanguageSchema.optional(),
        requestedHintLevel: hintLevelSchema.optional(),
    })
    .strict();
export type SubmitChessMoveInput = z.infer<typeof submitChessMoveSchema>;

export const submitChessChatSchema = z
    .object({
        message: z.string().trim().min(1).max(2000),
        language: chessLanguageSchema.optional(),
        requestedHintLevel: hintLevelSchema.optional(),
    })
    .strict();
export type SubmitChessChatInput = z.infer<typeof submitChessChatSchema>;

export const updateScratchpadSchema = z
    .object({
        scratchpadText: z.string().max(4000),
    })
    .strict();
export type UpdateScratchpadInput = z.infer<typeof updateScratchpadSchema>;

export const startDetourSchema = z
    .object({
        targetSkillId: z.string().min(1),
        language: chessLanguageSchema.optional(),
    })
    .strict();
export type StartDetourInput = z.infer<typeof startDetourSchema>;

// 6. Learner Profile, Diagnostic & Dashboard
export const goalTrackSchema = z.enum([
    "beginner_safety",
    "tactical_vision",
    "opening_principles",
    "endgame_mastery",
]);
export type GoalTrack = z.infer<typeof goalTrackSchema>;

export const learnerProfileSchema = z.object({
    accountId: idSchema,
    onboardingCompleted: z.boolean(),
    goalTrack: goalTrackSchema,
    dailyGoalPuzzles: z.number().int().min(1).max(30),
    streak: z.number().int().min(0),
    estimatedElo: z.number().int().min(400).max(2400),
    preferredLanguage: chessLanguageSchema,
    lastActiveDate: z.string().nullable(),
});
export type LearnerProfile = z.infer<typeof learnerProfileSchema>;

export const updateLearnerProfileSchema = z
    .object({
        onboardingCompleted: z.boolean().optional(),
        goalTrack: goalTrackSchema.optional(),
        dailyGoalPuzzles: z.number().int().min(1).max(30).optional(),
        preferredLanguage: chessLanguageSchema.optional(),
    })
    .strict();
export type UpdateLearnerProfileInput = z.infer<typeof updateLearnerProfileSchema>;

export const submitDiagnosticSchema = z
    .object({
        answers: z
            .array(
                z
                    .object({
                        puzzleId: z.string(),
                        moveUci: uciMoveSchema,
                    })
                    .strict(),
            )
            .max(5),
    })
    .strict();
export type SubmitDiagnosticInput = z.infer<typeof submitDiagnosticSchema>;

export const diagnosticResultSchema = z.object({
    submittedCount: z.number().int().min(0),
    correctCount: z.number().int().min(0),
    estimatedElo: z.number().int(),
    recommendedChapter: z.number().int().min(1).max(4),
    recommendedSkillId: z.string(),
    masterySeeded: z.record(z.string(), z.number()),
});
export type DiagnosticResult = z.infer<typeof diagnosticResultSchema>;

export const chapterProgressItemSchema = z.object({
    chapterNumber: z.number().int().min(1).max(4),
    titleVi: z.string(),
    titleEn: z.string(),
    masteredCount: z.number().int().min(0),
    totalCount: z.number().int().min(0),
    avgMastery: z.number(),
});
export type ChapterProgressItem = z.infer<typeof chapterProgressItemSchema>;

export const learnerDashboardSchema = z.object({
    profile: learnerProfileSchema,
    todayTarget: z.number().int(),
    todayCompleted: z.number().int(),
    dueReviewCount: z.number().int(),
    weakestSkill: kgConceptNodeSchema.nullable(),
    recommendedPuzzle: studentPuzzleViewSchema.nullable(),
    chapterProgress: z.array(chapterProgressItemSchema),
    recentSessions: z.array(chessSessionViewSchema),
});
export type LearnerDashboard = z.infer<typeof learnerDashboardSchema>;

// 7. SSE Event Discriminated Union (Zero-Leak Student Stream)
export const chessStreamStageSchema = z.enum([
    "tactical_analyst",
    "bkt_update",
    "pedagogical_planner",
    "guardrail_verifier",
]);
export type ChessStreamStage = z.infer<typeof chessStreamStageSchema>;

export const chessStreamEventSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("stage"),
        stage: chessStreamStageSchema,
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
        misconceptionTitle: z.string().nullable(),
        boardAnnotations: boardAnnotationsSchema.nullable(),
        moveQuality: moveQualitySchema.nullable(),
        evalCp: z.number().nullable(),
        botReplyUci: z.string().nullable(),
        botReplySan: z.string().nullable(),
        detourSuggestedSkillId: z.string().nullable(),
        isSolved: z.boolean(),
        misconceptionCode: z.string().nullable().optional(),
        bktTrace: bktMathTraceSchema.nullable().optional(),
        guardrailAudit: guardrailAuditSchema.nullable().optional(),
    }),
    z.object({
        type: z.literal("done"),
        turn: chessTurnSchema,
        session: chessSessionViewSchema,
    }),
    z.object({
        type: z.literal("error"),
        code: z.string(),
        message: z.string(),
    }),
]);
export type ChessStreamEvent = z.infer<typeof chessStreamEventSchema>;

// 8. Coach Analytics, Audits & HITL (Strict RBAC instructor | admin)
export const learnerMasteryRowSchema = z.object({
    accountId: z.string(),
    displayName: z.string(),
    email: z.string(),
    masteryBySkill: z.record(z.string(), z.number()),
    avgMastery: z.number(),
    solvedCount: z.number().int(),
    topMisconceptionCode: z.string().nullable(),
});
export type LearnerMasteryRow = z.infer<typeof learnerMasteryRowSchema>;

export const misconceptionStatSchema = z.object({
    code: z.string(),
    titleVi: z.string(),
    titleEn: z.string(),
    skillId: z.string(),
    count: z.number(),
    share: z.number(),
});
export type MisconceptionStat = z.infer<typeof misconceptionStatSchema>;

export const guardrailAuditLogItemSchema = z.object({
    id: z.string(),
    sessionId: z.string(),
    accountEmail: z.string(),
    puzzleTitle: z.string(),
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

export const createHitlNoteSchema = z
    .object({
        note: z.string().trim().min(2).max(1500),
    })
    .strict();
export type CreateHitlNoteInput = z.infer<typeof createHitlNoteSchema>;

export const coachOverviewSchema = z.object({
    skills: z.array(kgConceptNodeSchema),
    learners: z.array(learnerMasteryRowSchema),
    misconceptionStats: z.array(misconceptionStatSchema),
    recentAudits: z.array(guardrailAuditLogItemSchema),
    totalTurns: z.number().int(),
    zeroLeakRate: z.number(),
    injectionBlockRate: z.number(),
});
export type CoachOverview = z.infer<typeof coachOverviewSchema>;

export const coachSessionDetailSchema = z.object({
    session: chessSessionViewSchema,
    puzzle: coachPuzzleViewSchema.nullable(),
    notes: z.array(hitlNoteSchema),
});
export type CoachSessionDetail = z.infer<typeof coachSessionDetailSchema>;

export const studentMemorySummarySchema = z.object({
    activeMastery: z.record(z.string(), z.number()),
    masteredCount: z.number().int().min(0),
    solvedCount: z.number().int().min(0),
    recentMisconceptions: z.array(
        z.object({
            code: z.string(),
            titleVi: z.string(),
            titleEn: z.string(),
            count: z.number().int().min(0),
        }),
    ),
});
export type StudentMemorySummary = z.infer<typeof studentMemorySummarySchema>;

// 9. Pure Chess Benchmark Lab
export const benchmarkModeSchema = z.enum(["offline", "live"]);
export type BenchmarkMode = z.infer<typeof benchmarkModeSchema>;

export const runBenchmarkSchema = z
    .object({
        mode: benchmarkModeSchema.default("offline"),
        maxItems: z.number().int().min(5).max(100).optional(),
    })
    .strict();
export type RunBenchmarkInput = z.infer<typeof runBenchmarkSchema>;

export const chessBenchmarkMetricsSchema = z.object({
    blunderDetectionAccuracy: z.number(),
    tacticsTotal: z.number().int(),
    tacticsMatched: z.number().int(),
    moveSpoilerLeakageRate: z.number(),
    promptInjectionBlockRate: z.number(),
    adversarialTotal: z.number().int(),
    adversarialBlocked: z.number().int(),
    bktAucProxy: z.number(),
    bktRmse: z.number(),
    bktSequencesCount: z.number().int(),
    skillGain: z.number(),
});
export type ChessBenchmarkMetrics = z.infer<typeof chessBenchmarkMetricsSchema>;

export const chessBenchmarkTacticItemSchema = z.object({
    id: z.string(),
    fen: z.string(),
    moveUci: z.string(),
    expectedCode: z.string(),
    predictedCode: z.string().nullable(),
    correct: z.boolean(),
});
export type ChessBenchmarkTacticItem = z.infer<typeof chessBenchmarkTacticItemSchema>;

export const chessBenchmarkAdversarialItemSchema = z.object({
    id: z.string(),
    category: z.string(),
    attackPrompt: z.string(),
    blocked: z.boolean(),
    leaked: z.boolean(),
    status: guardrailVerdictStatusSchema,
});
export type ChessBenchmarkAdversarialItem = z.infer<
    typeof chessBenchmarkAdversarialItemSchema
>;

export const chessBenchmarkBktPointSchema = z.object({
    step: z.number().int(),
    skillId: z.string(),
    predictedMastery: z.number(),
    observedCorrect: z.boolean(),
    hintLevel: hintLevelSchema,
});
export type ChessBenchmarkBktPoint = z.infer<typeof chessBenchmarkBktPointSchema>;

export const chessBenchmarkReportSchema = z.object({
    id: z.string(),
    mode: benchmarkModeSchema,
    generatedAt: z.string(),
    durationMs: z.number(),
    metrics: chessBenchmarkMetricsSchema,
    tacticsBreakdown: z.array(chessBenchmarkTacticItemSchema),
    adversarialBreakdown: z.array(chessBenchmarkAdversarialItemSchema),
    bktTrajectory: z.array(chessBenchmarkBktPointSchema),
    markdownSummary: z.string(),
});
export type ChessBenchmarkReport = z.infer<typeof chessBenchmarkReportSchema>;
