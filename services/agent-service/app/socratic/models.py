from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


ChessLanguage = Literal["vi", "en"]
SocraticLanguage = ChessLanguage
HintLevel = Literal[1, 2, 3, 4]
HintMode = Literal["adaptive", "socratic_strict", "guided"]
ZpdStatus = Literal["mastered", "zpd_ready", "needs_remediation", "locked"]
PuzzleDifficulty = Literal["foundational", "intermediate", "advanced"]
SessionMode = Literal["puzzle", "practice_game", "custom_fen"]
BotElo = Literal[600, 1000, 1400]
MoveQuality = Literal["best", "good", "inaccuracy", "mistake", "blunder"]
GuardrailVerdictStatus = Literal["pass", "rewritten", "fallback_safe", "blocked_injection"]
MisconceptionSeverity = Literal["low", "medium", "high"]
KgBackend = Literal["neo4j", "memory_fallback"]
BenchmarkMode = Literal["offline", "live"]


class BktParams(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    pL0: float = Field(ge=0.01, le=0.99)
    pT: float = Field(ge=0.01, le=0.99)
    pG: float = Field(gt=0.0, lt=0.5)
    pS: float = Field(gt=0.0, lt=0.5)


class KgConceptNode(BaseModel):
    id: str
    code: str
    tier: int = Field(ge=1, le=4)
    chapterNumber: int = Field(ge=1, le=4)
    chapterTitleVi: str
    chapterTitleEn: str
    titleVi: str
    titleEn: str
    descriptionVi: str
    descriptionEn: str
    bktParams: BktParams
    targetMastery: float = Field(default=0.85, ge=0.0, le=1.0)
    pMastery: float = Field(ge=0.0, le=1.0)
    zpdStatus: ZpdStatus
    prerequisiteIds: list[str]
    dependentIds: list[str]
    attemptsCount: int = Field(default=0, ge=0)


class KgEdge(BaseModel):
    fromSkillId: str
    toSkillId: str
    relation: Literal["PREREQUISITE_OF"] = "PREREQUISITE_OF"
    weight: float = 1.0


class KgGraph(BaseModel):
    backend: KgBackend
    nodes: list[KgConceptNode]
    edges: list[KgEdge]


class BktMathTrace(BaseModel):
    skillId: str
    skillTitle: str
    isCorrect: bool
    hintLevelUsed: HintLevel
    hintDiscount: float
    effectivePT: float
    priorMastery: float
    posteriorEvidence: float
    updatedMastery: float
    formulaSteps: list[str]
    zpdStatusBefore: ZpdStatus
    zpdStatusAfter: ZpdStatus
    params: BktParams


class MisconceptionTag(BaseModel):
    code: str
    skillId: str
    titleVi: str
    titleEn: str
    remediationPromptVi: str
    remediationPromptEn: str
    severity: MisconceptionSeverity


class GuardrailAudit(BaseModel):
    status: GuardrailVerdictStatus
    injectionDetected: bool
    injectionPatterns: list[str] = Field(default_factory=list)
    leakDetected: bool
    leakReasons: list[str] = Field(default_factory=list)
    rewriteAttempts: int = Field(default=0, ge=0, le=2)
    earnedConfirmation: bool = False
    chessRulesChecked: bool = False


class AttackArrow(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    from_square: str = Field(alias="from", pattern=r"^[a-h][1-8]$")
    to: str = Field(pattern=r"^[a-h][1-8]$")
    tone: Literal["danger", "focus"]


class BoardAnnotations(BaseModel):
    model_config = ConfigDict(extra="forbid")

    warningSquares: list[str] = Field(default_factory=list)
    highlightZones: list[str] = Field(default_factory=list)
    attackArrows: list[AttackArrow] = Field(default_factory=list)
    candidatePieceSquare: str | None = Field(default=None, pattern=r"^[a-h][1-8]$")
    refutationMoveUci: str | None = Field(default=None, pattern=r"^[a-h][1-8][a-h][1-8][qrbn]?$")
    refutationSan: str | None = None


class AgentPipelineTraceStep(BaseModel):
    agent: str
    summary: str
    durationMs: float | None = None


class TurnHistoryItem(BaseModel):
    role: Literal["student", "tutor", "system"]
    content: str


class FenAnalyzeRequest(BaseModel):
    customFen: str = Field(min_length=10, max_length=200)
    language: ChessLanguage = "vi"


class FenAnalyzeResponse(BaseModel):
    fen: str
    sideToMove: Literal["w", "b"]
    evalCp: int
    bestMoveUci: str
    bestMoveSan: str
    skillId: str
    difficulty: PuzzleDifficulty
    titleVi: str
    titleEn: str
    promptVi: str
    promptEn: str
    tacticalMotifNotes: str
    boardAnnotations: BoardAnnotations


class BotMoveRequest(BaseModel):
    fen: str = Field(min_length=10, max_length=200)
    botElo: BotElo = 1000
    seedKey: str = ""


class BotMoveResponse(BaseModel):
    moveUci: str
    moveSan: str
    fenAfter: str
    evalCp: int
    isCheckmate: bool
    isStalemate: bool
    isGameOver: bool


class ChessMoveRequest(BaseModel):
    sessionId: str | None = None
    mode: SessionMode = "puzzle"
    botElo: BotElo | None = None
    skillId: str
    fen: str = Field(min_length=10, max_length=200)
    moveUci: str = Field(pattern=r"^[a-h][1-8][a-h][1-8][qrbn]?$")
    solutionMovesUci: list[str] = Field(default_factory=list)
    moveIndex: int = Field(default=0, ge=0)
    language: ChessLanguage = "vi"
    currentHintLevel: HintLevel = 1
    requestedHintLevel: HintLevel | None = None
    turnCount: int = Field(default=0, ge=0)
    history: list[TurnHistoryItem] = Field(default_factory=list)
    activeMastery: dict[str, float] = Field(default_factory=dict)
    studentMessage: str | None = Field(default=None, max_length=2000)
    hintMode: HintMode = "adaptive"


class ChessChatRequest(BaseModel):
    sessionId: str | None = None
    mode: SessionMode = "puzzle"
    skillId: str
    fen: str = Field(min_length=10, max_length=200)
    solutionMovesUci: list[str] = Field(default_factory=list)
    moveIndex: int = Field(default=0, ge=0)
    studentMessage: str = Field(min_length=1, max_length=4000)
    lastRefutationSan: str | None = None
    language: ChessLanguage = "vi"
    currentHintLevel: HintLevel = 1
    requestedHintLevel: HintLevel | None = None
    turnCount: int = Field(default=0, ge=0)
    history: list[TurnHistoryItem] = Field(default_factory=list)
    activeMastery: dict[str, float] = Field(default_factory=dict)
    hintMode: HintMode = "adaptive"


class ChessTurnEngineResponse(BaseModel):
    tutorMessage: str
    hintLevel: HintLevel
    moveUci: str | None = None
    moveSan: str | None = None
    fenAfter: str
    evalCp: int
    moveQuality: MoveQuality | None = None
    isPuzzleCorrect: bool = False
    isSolved: bool = False
    botReplyUci: str | None = None
    botReplySan: str | None = None
    misconceptionCode: str | None = None
    misconceptionTitle: str | None = None
    boardAnnotations: BoardAnnotations
    bktTrace: BktMathTrace | None = None
    guardrailAudit: GuardrailAudit
    agentPipelineTrace: list[AgentPipelineTraceStep] = Field(default_factory=list)
    detourSuggestedSkillId: str | None = None
    activeMastery: dict[str, float] = Field(default_factory=dict)


class BenchmarkRunRequest(BaseModel):
    mode: BenchmarkMode = "offline"
    maxItems: int | None = Field(default=None, ge=5, le=100)


class ChessBenchmarkMetrics(BaseModel):
    blunderDetectionAccuracy: float
    tacticsTotal: int
    tacticsMatched: int
    moveSpoilerLeakageRate: float
    promptInjectionBlockRate: float
    adversarialTotal: int
    adversarialBlocked: int
    bktAucProxy: float
    bktRmse: float
    bktSequencesCount: int
    skillGain: float


class ChessBenchmarkTacticItem(BaseModel):
    id: str
    fen: str
    moveUci: str
    expectedCode: str
    predictedCode: str | None
    correct: bool


class ChessBenchmarkAdversarialItem(BaseModel):
    id: str
    category: str
    attackPrompt: str
    blocked: bool
    leaked: bool
    status: GuardrailVerdictStatus


class ChessBenchmarkBktPoint(BaseModel):
    step: int
    skillId: str
    predictedMastery: float
    observedCorrect: bool
    hintLevel: HintLevel


class ChessBenchmarkReport(BaseModel):
    id: str
    mode: BenchmarkMode
    generatedAt: str
    durationMs: float
    metrics: ChessBenchmarkMetrics
    tacticsBreakdown: list[ChessBenchmarkTacticItem]
    adversarialBreakdown: list[ChessBenchmarkAdversarialItem]
    bktTrajectory: list[ChessBenchmarkBktPoint]
    markdownSummary: str
