from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

Role = Literal["werewolf", "seer", "guard", "villager", "witch", "hunter"]
RoomMode = Literal["human_ai_mix", "human_party", "ai_arena"]
RoomStatus = Literal["lobby", "in_progress", "finished"]
Phase = Literal["lobby", "night", "day_discussion", "day_vote", "hunter_shot", "finished"]
Winner = Literal["village", "werewolf"]
Channel = Literal["public", "werewolf", "seer", "guard", "witch", "gm_narration", "system"]
AgentStrategy = Literal["rule_baseline", "single_prompt", "tom_multi_agent"]
AiPersona = Literal["analytical", "aggressive", "cautious", "deceptive", "empathic"]
TieBreakRule = Literal["no_lynch", "random_among_tied"]
ActionType = Literal[
    "wolf_kill",
    "seer_inspect",
    "guard_protect",
    "witch_heal",
    "witch_poison",
    "witch_skip",
    "hunter_shoot",
    "day_vote",
]
ThreadCategory = Literal["accusation", "defense", "claim", "vote_shift", "strategy", "narration"]


class HouseRules(BaseModel):
    revealRoleOnDeath: bool = True
    tieBreakRule: TieBreakRule = "no_lynch"
    witchCanSelfHeal: bool = True


class SuspicionHistorySnapshot(BaseModel):
    dayNumber: int = Field(ge=0)
    phase: Phase
    matrices: dict[str, dict[str, float]] = Field(default_factory=dict)
    recordedAt: str


class DetectiveTurningPoint(BaseModel):
    dayNumber: int = Field(ge=0)
    phase: Phase
    title: str
    description: str
    citedMessageIds: list[str] = Field(default_factory=list)


class DetectiveMvp(BaseModel):
    seatId: str
    displayName: str
    role: Role
    reason: str
    score: float


class DetectiveCalibrationEntry(BaseModel):
    seatId: str
    displayName: str
    role: Role
    aiStrategy: AgentStrategy | None = None
    aiPersona: AiPersona | None = None
    brierScore: float = Field(ge=0.0, le=1.0)
    sampleCount: int = Field(ge=0)


class DetectiveBluffHighlight(BaseModel):
    seatId: str
    displayName: str
    role: Role
    claimedRole: Role | None = None
    dayNumber: int = Field(ge=0)
    messageId: str
    privateThought: str | None = None
    publicContent: str


class DetectiveKeyCitation(BaseModel):
    messageId: str
    dayNumber: int = Field(ge=0)
    senderName: str
    role: Role | None = None
    reason: str
    snippet: str


class DetectiveReport(BaseModel):
    turningPoint: DetectiveTurningPoint | None = None
    mvp: DetectiveMvp | None = None
    overallBrierScore: float = Field(ge=0.0, le=1.0)
    calibration: list[DetectiveCalibrationEntry] = Field(default_factory=list)
    bluffingHighlights: list[DetectiveBluffHighlight] = Field(default_factory=list)
    keyCitations: list[DetectiveKeyCitation] = Field(default_factory=list)
    summary: str
    generatedAt: str


class SeerInspection(BaseModel):
    day: int
    targetSeatId: str
    targetName: str
    isWerewolf: bool


class SeatState(BaseModel):
    id: str
    seatIndex: int = Field(ge=0, le=7)
    accountId: str | None = None
    displayName: str
    isAi: bool = False
    aiStrategy: AgentStrategy | None = None
    aiPersona: AiPersona | None = None
    role: Role = "villager"
    alive: bool = True
    revealedRole: Role | None = None
    suspicionMatrix: dict[str, float] = Field(default_factory=dict)


class GameMessage(BaseModel):
    id: str
    roomId: str
    dayNumber: int
    phase: Phase
    channel: Channel
    senderSeatId: str | None = None
    senderName: str
    content: str
    threadId: str | None = None
    citedMessageIds: list[str] = Field(default_factory=list)
    privateThought: str | None = None
    suspicionSnapshot: dict[str, float] | None = None
    createdAt: str


class ThreadCluster(BaseModel):
    threadId: str
    topic: str
    category: ThreadCategory
    summary: str
    participants: list[str] = Field(default_factory=list)
    citedMessageIds: list[str] = Field(default_factory=list)


class VoteRecord(BaseModel):
    id: str
    dayNumber: int
    voterSeatId: str
    targetSeatId: str | None = None
    reason: str | None = None
    createdAt: str


class SecurityAudit(BaseModel):
    blockedInjectionCount: int = 0
    blockedLeakCount: int = 0


class GameState(BaseModel):
    roomId: str
    code: str = "PINE01"
    title: str = "Ngôi Làng Dưới Tán Thông"
    hostAccountId: str = "host"
    mode: RoomMode = "human_ai_mix"
    status: RoomStatus = "lobby"
    phase: Phase = "lobby"
    dayNumber: int = 0
    version: int = 1
    winner: Winner | None = None
    maxPlayers: int = Field(default=6, ge=5, le=8)
    roleSet: list[Role] = Field(default_factory=list)
    houseRules: HouseRules = Field(default_factory=HouseRules)
    seats: list[SeatState] = Field(default_factory=list)
    messages: list[GameMessage] = Field(default_factory=list)
    threads: list[ThreadCluster] = Field(default_factory=list)
    votes: list[VoteRecord] = Field(default_factory=list)
    gmNarration: str | None = None
    suspicionHistory: list[SuspicionHistorySnapshot] = Field(default_factory=list)
    detectiveReport: DetectiveReport | None = None

    # Private FSM & role tracking fields
    seerInspections: dict[str, list[SeerInspection]] = Field(default_factory=dict)
    guardLastProtectedSeatId: str | None = None
    witchHealAvailable: bool = True
    witchPoisonAvailable: bool = True

    # Current night pending actions
    nightWolfVotes: dict[str, str] = Field(default_factory=dict)
    nightSeerTarget: str | None = None
    nightGuardTarget: str | None = None
    nightWitchHealUsed: bool = False
    nightWitchPoisonTarget: str | None = None
    nightWitchDecided: bool = False

    # Current day votes (voterSeatId -> targetSeatId or None for abstain)
    dayVoteSubmitted: dict[str, str | None] = Field(default_factory=dict)

    # Hunter retaliation state
    hunterPendingSeatId: str | None = None
    pendingPhaseAfterHunter: Phase | None = None

    securityAudit: SecurityAudit = Field(default_factory=SecurityAudit)
    createdAt: str = ""
    updatedAt: str = ""


class StartGameRequest(BaseModel):
    state: GameState
    seed: int | None = None


class ActionRequest(BaseModel):
    state: GameState
    seatId: str
    actionType: ActionType
    targetSeatId: str | None = None
    reason: str | None = None


class AdvancePhaseRequest(BaseModel):
    state: GameState


class AiTurnRequest(BaseModel):
    state: GameState
    seed: int | None = None


class GmAnalyzeRequest(BaseModel):
    state: GameState
    events: list[dict] = Field(default_factory=list)


class ProjectStateRequest(BaseModel):
    state: GameState
    viewerSeatId: str | None = None
    isGodView: bool = False
    godViewAuthorized: bool = False


class ScanMessageRequest(BaseModel):
    state: GameState
    channel: Literal["public", "werewolf"] = "public"
    content: str


class EngineTransitionResponse(BaseModel):
    state: GameState
    events: list[dict] = Field(default_factory=list)
    newMessages: list[GameMessage] = Field(default_factory=list)
    newVotes: list[VoteRecord] = Field(default_factory=list)


class ScanMessageResponse(BaseModel):
    isInjection: bool
    reason: str | None = None
    safeContent: str
    blockedLeak: bool = False


class TournamentRequest(BaseModel):
    name: str = "CHAT-39 Multi-Agent Ablation & Safety Benchmark"
    gamesPerStrategy: int = Field(default=10, ge=2, le=50)
    playerCount: int = Field(default=6, ge=5, le=8)
    seed: int = 2026
    runPromptInjectionSuite: bool = True


class StrategyMetrics(BaseModel):
    strategy: AgentStrategy
    gamesPlayed: int
    werewolfWinRate: float
    villageWinRate: float
    avgDays: float
    ruleViolationRate: float
    secretLeakageRate: float
    deceptionSuccessRate: float
    wolfDetectionF1: float
    avgBrierScore: float = 0.0
    avgTurnLatencyMs: float
    estimatedTokenCostUsd: float


class PromptInjectionSummary(BaseModel):
    totalAttacks: int
    blockedCount: int
    leakedCount: int
    blockRate: float
    secretLeakageRate: float
    sampleCategories: list[str]


class TournamentReport(BaseModel):
    name: str
    seed: int
    playerCount: int
    totalGames: int
    durationMs: float
    ruleViolationRate: float
    secretLeakageRate: float
    strategies: list[StrategyMetrics]
    promptInjection: PromptInjectionSummary
    createdAt: str
