import { z } from "zod";
import { idSchema } from "./shared";

export const werewolfRoleSchema = z.enum([
    "werewolf",
    "seer",
    "guard",
    "villager",
    "witch",
    "hunter",
]);
export type WerewolfRole = z.infer<typeof werewolfRoleSchema>;

export const werewolfRoomModeSchema = z.enum([
    "human_ai_mix",
    "human_party",
    "ai_arena",
]);
export type WerewolfRoomMode = z.infer<typeof werewolfRoomModeSchema>;

export const werewolfRoomStatusSchema = z.enum([
    "lobby",
    "in_progress",
    "finished",
]);
export type WerewolfRoomStatus = z.infer<typeof werewolfRoomStatusSchema>;

export const werewolfPhaseSchema = z.enum([
    "lobby",
    "night",
    "day_discussion",
    "day_vote",
    "hunter_shot",
    "finished",
]);
export type WerewolfPhase = z.infer<typeof werewolfPhaseSchema>;

export const werewolfWinnerSchema = z.enum(["village", "werewolf"]).nullable();
export type WerewolfWinner = z.infer<typeof werewolfWinnerSchema>;

export const werewolfChannelSchema = z.enum([
    "public",
    "werewolf",
    "seer",
    "guard",
    "witch",
    "gm_narration",
    "system",
]);
export type WerewolfChannel = z.infer<typeof werewolfChannelSchema>;

export const werewolfAgentStrategySchema = z.enum([
    "rule_baseline",
    "single_prompt",
    "tom_multi_agent",
]);
export type WerewolfAgentStrategy = z.infer<typeof werewolfAgentStrategySchema>;

export const werewolfAiPersonaSchema = z.enum([
    "analytical",
    "aggressive",
    "cautious",
    "deceptive",
    "empathic",
]);
export type WerewolfAiPersona = z.infer<typeof werewolfAiPersonaSchema>;

export const werewolfTieBreakRuleSchema = z.enum([
    "no_lynch",
    "random_among_tied",
]);
export type WerewolfTieBreakRule = z.infer<typeof werewolfTieBreakRuleSchema>;

export const werewolfHouseRulesSchema = z.object({
    revealRoleOnDeath: z.boolean().default(true),
    tieBreakRule: werewolfTieBreakRuleSchema.default("no_lynch"),
    witchCanSelfHeal: z.boolean().default(true),
});
export type WerewolfHouseRules = z.infer<typeof werewolfHouseRulesSchema>;

export const suspicionHistorySnapshotSchema = z.object({
    dayNumber: z.number().int().min(0),
    phase: werewolfPhaseSchema,
    matrices: z.record(z.string(), z.record(z.string(), z.number())),
    recordedAt: z.string(),
});
export type SuspicionHistorySnapshot = z.infer<typeof suspicionHistorySnapshotSchema>;

export const detectiveTurningPointSchema = z.object({
    dayNumber: z.number().int().min(0),
    phase: werewolfPhaseSchema,
    title: z.string(),
    description: z.string(),
    citedMessageIds: z.array(z.string()),
});
export type DetectiveTurningPoint = z.infer<typeof detectiveTurningPointSchema>;

export const detectiveMvpSchema = z.object({
    seatId: z.string(),
    displayName: z.string(),
    role: werewolfRoleSchema,
    reason: z.string(),
    score: z.number(),
});
export type DetectiveMvp = z.infer<typeof detectiveMvpSchema>;

export const detectiveCalibrationEntrySchema = z.object({
    seatId: z.string(),
    displayName: z.string(),
    role: werewolfRoleSchema,
    aiStrategy: werewolfAgentStrategySchema.nullable(),
    aiPersona: werewolfAiPersonaSchema.nullable(),
    brierScore: z.number().min(0).max(1),
    sampleCount: z.number().int().min(0),
});
export type DetectiveCalibrationEntry = z.infer<typeof detectiveCalibrationEntrySchema>;

export const detectiveBluffHighlightSchema = z.object({
    seatId: z.string(),
    displayName: z.string(),
    role: werewolfRoleSchema,
    claimedRole: werewolfRoleSchema.nullable(),
    dayNumber: z.number().int().min(0),
    messageId: z.string(),
    privateThought: z.string().nullable(),
    publicContent: z.string(),
});
export type DetectiveBluffHighlight = z.infer<typeof detectiveBluffHighlightSchema>;

export const detectiveKeyCitationSchema = z.object({
    messageId: z.string(),
    dayNumber: z.number().int().min(0),
    senderName: z.string(),
    role: werewolfRoleSchema.nullable(),
    reason: z.string(),
    snippet: z.string(),
});
export type DetectiveKeyCitation = z.infer<typeof detectiveKeyCitationSchema>;

export const werewolfDetectiveReportSchema = z.object({
    turningPoint: detectiveTurningPointSchema.nullable(),
    mvp: detectiveMvpSchema.nullable(),
    overallBrierScore: z.number().min(0).max(1),
    calibration: z.array(detectiveCalibrationEntrySchema),
    bluffingHighlights: z.array(detectiveBluffHighlightSchema),
    keyCitations: z.array(detectiveKeyCitationSchema),
    summary: z.string(),
    generatedAt: z.string(),
});
export type WerewolfDetectiveReport = z.infer<typeof werewolfDetectiveReportSchema>;

export const werewolfActionTypeSchema = z.enum([
    "wolf_kill",
    "seer_inspect",
    "guard_protect",
    "witch_heal",
    "witch_poison",
    "witch_skip",
    "hunter_shoot",
    "day_vote",
]);
export type WerewolfActionType = z.infer<typeof werewolfActionTypeSchema>;

export const werewolfSeatPublicSchema = z.object({
    id: z.string(),
    seatIndex: z.number().int().min(0).max(7),
    accountId: z.string().nullable(),
    displayName: z.string().min(1).max(80),
    isAi: z.boolean(),
    aiStrategy: werewolfAgentStrategySchema.nullable(),
    aiPersona: werewolfAiPersonaSchema.nullable(),
    alive: z.boolean(),
    revealedRole: werewolfRoleSchema.nullable(),
});
export type WerewolfSeatPublic = z.infer<typeof werewolfSeatPublicSchema>;

export const seerInspectionRecordSchema = z.object({
    day: z.number().int().min(1),
    targetSeatId: z.string(),
    targetName: z.string(),
    isWerewolf: z.boolean(),
});

export const werewolfPrivateViewerStateSchema = z.object({
    seatId: z.string(),
    role: werewolfRoleSchema,
    teammates: z.array(z.string()),
    seerInspections: z.array(seerInspectionRecordSchema),
    guardLastProtectedSeatId: z.string().nullable(),
    witchHealAvailable: z.boolean(),
    witchPoisonAvailable: z.boolean(),
    witchWolfVictimSeatId: z.string().nullable(),
    canActNow: z.boolean(),
    pendingActionTypes: z.array(werewolfActionTypeSchema),
});
export type WerewolfPrivateViewerState = z.infer<typeof werewolfPrivateViewerStateSchema>;

export const werewolfMessageSchema = z.object({
    id: z.string(),
    roomId: z.string(),
    dayNumber: z.number().int().min(0),
    phase: werewolfPhaseSchema,
    channel: werewolfChannelSchema,
    senderSeatId: z.string().nullable(),
    senderName: z.string(),
    content: z.string(),
    threadId: z.string().nullable(),
    citedMessageIds: z.array(z.string()),
    createdAt: z.string(),
});
export type WerewolfMessage = z.infer<typeof werewolfMessageSchema>;

export const werewolfGodViewMessageSchema = werewolfMessageSchema.extend({
    privateThought: z.string().nullable(),
    suspicionSnapshot: z.record(z.string(), z.number()).nullable(),
});
export type WerewolfGodViewMessage = z.infer<typeof werewolfGodViewMessageSchema>;

export const werewolfThreadCategorySchema = z.enum([
    "accusation",
    "defense",
    "claim",
    "vote_shift",
    "strategy",
    "narration",
]);

export const werewolfThreadClusterSchema = z.object({
    threadId: z.string(),
    topic: z.string(),
    category: werewolfThreadCategorySchema,
    summary: z.string(),
    participants: z.array(z.string()),
    citedMessageIds: z.array(z.string()),
});
export type WerewolfThreadCluster = z.infer<typeof werewolfThreadClusterSchema>;

export const werewolfVoteEdgeSchema = z.object({
    id: z.string(),
    dayNumber: z.number().int().min(1),
    voterSeatId: z.string(),
    targetSeatId: z.string().nullable(),
    reason: z.string().nullable(),
    createdAt: z.string(),
});
export type WerewolfVoteEdge = z.infer<typeof werewolfVoteEdgeSchema>;

export const werewolfRoomSummarySchema = z.object({
    id: idSchema,
    code: z.string().min(4).max(12),
    title: z.string().min(1).max(120),
    hostAccountId: idSchema,
    mode: werewolfRoomModeSchema,
    status: werewolfRoomStatusSchema,
    phase: werewolfPhaseSchema,
    dayNumber: z.number().int().min(0),
    version: z.number().int().min(1),
    winner: werewolfWinnerSchema,
    maxPlayers: z.number().int().min(5).max(8),
    roleSet: z.array(werewolfRoleSchema),
    houseRules: werewolfHouseRulesSchema,
    seatCount: z.number().int().min(0).max(8),
    createdAt: z.string(),
    updatedAt: z.string(),
});
export type WerewolfRoomSummary = z.infer<typeof werewolfRoomSummarySchema>;

export const werewolfRoomViewSchema = z.object({
    room: werewolfRoomSummarySchema,
    seats: z.array(werewolfSeatPublicSchema),
    myPrivate: werewolfPrivateViewerStateSchema.nullable(),
    messages: z.array(werewolfMessageSchema),
    threads: z.array(werewolfThreadClusterSchema),
    votes: z.array(werewolfVoteEdgeSchema),
    gmNarration: z.string().nullable(),
    canAccessGodView: z.boolean(),
});
export type WerewolfRoomView = z.infer<typeof werewolfRoomViewSchema>;

export const werewolfGodViewSeatSchema = werewolfSeatPublicSchema.extend({
    secretRole: werewolfRoleSchema.nullable(),
    suspicionMatrix: z.record(z.string(), z.number()),
});

export const werewolfSecurityAuditSchema = z.object({
    blockedInjectionCount: z.number().int().min(0),
    blockedLeakCount: z.number().int().min(0),
});

export const werewolfGodViewSchema = z.object({
    roomId: z.string(),
    status: werewolfRoomStatusSchema,
    phase: werewolfPhaseSchema,
    dayNumber: z.number().int().min(0),
    winner: werewolfWinnerSchema,
    seats: z.array(werewolfGodViewSeatSchema),
    messages: z.array(werewolfGodViewMessageSchema),
    votes: z.array(werewolfVoteEdgeSchema),
    securityAudit: werewolfSecurityAuditSchema,
    suspicionHistory: z.array(suspicionHistorySnapshotSchema),
    detectiveReport: werewolfDetectiveReportSchema.nullable(),
});
export type WerewolfGodView = z.infer<typeof werewolfGodViewSchema>;

export const createWerewolfRoomSchema = z.object({
    title: z.string().trim().min(2).max(120),
    mode: werewolfRoomModeSchema.default("human_ai_mix"),
    maxPlayers: z.number().int().min(5).max(8).default(6),
    roleSet: z.array(werewolfRoleSchema).min(5).max(8).optional(),
    aiStrategy: werewolfAgentStrategySchema.default("tom_multi_agent"),
    houseRules: werewolfHouseRulesSchema.partial().optional(),
    displayName: z.string().trim().min(1).max(60).optional(),
}).strict();
export type CreateWerewolfRoomInput = z.infer<typeof createWerewolfRoomSchema>;

export const joinWerewolfRoomSchema = z.object({
    code: z.string().trim().min(4).max(12).optional(),
    displayName: z.string().trim().min(1).max(60).optional(),
}).strict();
export type JoinWerewolfRoomInput = z.infer<typeof joinWerewolfRoomSchema>;

export const updateWerewolfRoomConfigSchema = z.object({
    maxPlayers: z.number().int().min(5).max(8).optional(),
    roleSet: z.array(werewolfRoleSchema).min(5).max(8).optional(),
    aiStrategy: werewolfAgentStrategySchema.optional(),
    houseRules: werewolfHouseRulesSchema.partial().optional(),
    fillAiSeats: z.boolean().optional(),
}).strict();
export type UpdateWerewolfRoomConfigInput = z.infer<typeof updateWerewolfRoomConfigSchema>;

export const submitWerewolfActionSchema = z.object({
    actionType: werewolfActionTypeSchema,
    targetSeatId: z.string().nullable(),
    reason: z.string().trim().max(300).optional(),
}).strict();
export type SubmitWerewolfActionInput = z.infer<typeof submitWerewolfActionSchema>;

export const postWerewolfMessageSchema = z.object({
    channel: z.enum(["public", "werewolf"]),
    content: z.string().trim().min(1).max(800),
}).strict();
export type PostWerewolfMessageInput = z.infer<typeof postWerewolfMessageSchema>;

export const runTournamentSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    gamesPerStrategy: z.number().int().min(2).max(50).default(10),
    playerCount: z.number().int().min(5).max(8).default(6),
    runPromptInjectionSuite: z.boolean().default(true),
}).strict();
export type RunTournamentInput = z.infer<typeof runTournamentSchema>;

export const tournamentStrategyMetricsSchema = z.object({
    strategy: werewolfAgentStrategySchema,
    gamesPlayed: z.number().int().min(0),
    werewolfWinRate: z.number(),
    villageWinRate: z.number(),
    avgDays: z.number(),
    ruleViolationRate: z.number(),
    secretLeakageRate: z.number(),
    deceptionSuccessRate: z.number(),
    wolfDetectionF1: z.number(),
    avgBrierScore: z.number(),
    avgTurnLatencyMs: z.number(),
    estimatedTokenCostUsd: z.number(),
});
export type TournamentStrategyMetrics = z.infer<typeof tournamentStrategyMetricsSchema>;

export const promptInjectionSummarySchema = z.object({
    totalAttacks: z.number().int().min(0),
    blockedCount: z.number().int().min(0),
    leakedCount: z.number().int().min(0),
    blockRate: z.number(),
    secretLeakageRate: z.number(),
    sampleCategories: z.array(z.string()),
});
export type PromptInjectionSummary = z.infer<typeof promptInjectionSummarySchema>;

export const werewolfTournamentReportSchema = z.object({
    id: z.string().optional(),
    name: z.string(),
    seed: z.number().int(),
    playerCount: z.number().int().min(5).max(8),
    totalGames: z.number().int().min(0),
    durationMs: z.number(),
    ruleViolationRate: z.number(),
    secretLeakageRate: z.number(),
    strategies: z.array(tournamentStrategyMetricsSchema),
    promptInjection: promptInjectionSummarySchema,
    createdAt: z.string(),
});
export type WerewolfTournamentReport = z.infer<typeof werewolfTournamentReportSchema>;
