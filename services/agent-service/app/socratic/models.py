from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


SocraticLanguage = Literal["vi", "en"]
HintLevel = Literal[1, 2, 3, 4]
HintMode = Literal["adaptive", "socratic_strict", "guided"]
ZpdStatus = Literal["mastered", "zpd_ready", "needs_remediation", "locked"]
ProblemDifficulty = Literal["foundational", "intermediate", "advanced"]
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
    titleVi: str
    titleEn: str
    descriptionVi: str
    descriptionEn: str
    bktParams: BktParams
    pMastery: float = Field(ge=0.0, le=1.0)
    zpdStatus: ZpdStatus
    prerequisiteIds: list[str]
    dependentIds: list[str]
    attemptsCount: int = Field(default=0, ge=0)


class KgEdge(BaseModel):
    fromConceptId: str
    toConceptId: str
    relation: Literal["PREREQUISITE_OF"] = "PREREQUISITE_OF"
    weight: float = 1.0


class KgGraph(BaseModel):
    backend: KgBackend
    nodes: list[KgConceptNode]
    edges: list[KgEdge]


class BktMathTrace(BaseModel):
    conceptId: str
    conceptTitle: str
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
    domain: str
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
    sympyChecked: bool = False


class AgentPipelineTraceStep(BaseModel):
    agent: str
    summary: str
    durationMs: float | None = None


class TurnHistoryItem(BaseModel):
    role: Literal["student", "tutor", "system"]
    content: str


class SocraticTurnRequest(BaseModel):
    sessionId: str | None = None
    problemId: str | None = None
    conceptId: str
    problemPrompt: str
    problemTitle: str | None = None
    canonicalAnswer: str
    solutionSteps: list[str] = Field(default_factory=list)
    studentMessage: str = Field(min_length=1, max_length=4000)
    language: SocraticLanguage = "vi"
    currentHintLevel: HintLevel = 1
    requestedHintLevel: HintLevel | None = None
    turnCount: int = Field(default=0, ge=0)
    history: list[TurnHistoryItem] = Field(default_factory=list)
    activeMastery: dict[str, float] = Field(default_factory=dict)
    attemptsByConcept: dict[str, int] = Field(default_factory=dict)
    hintMode: HintMode = "adaptive"


class SocraticTurnResponse(BaseModel):
    tutorMessage: str
    hintLevel: HintLevel
    misconceptionCode: str | None = None
    misconceptionTitle: str | None = None
    bktTrace: BktMathTrace | None = None
    guardrailAudit: GuardrailAudit
    agentPipelineTrace: list[AgentPipelineTraceStep] = Field(default_factory=list)
    detourSuggestedConceptId: str | None = None
    isSolved: bool = False
    activeMastery: dict[str, float] = Field(default_factory=dict)


class ProblemAnalyzeRequest(BaseModel):
    customProblemPrompt: str = Field(min_length=4, max_length=2000)
    language: SocraticLanguage = "vi"


class ProblemAnalyzeResponse(BaseModel):
    conceptId: str
    conceptTitleVi: str
    conceptTitleEn: str
    difficulty: ProblemDifficulty
    titleVi: str
    titleEn: str
    promptVi: str
    promptEn: str
    canonicalAnswer: str
    solutionSteps: list[str]
    isSymbolic: bool = True


class KgRequest(BaseModel):
    activeMastery: dict[str, float] = Field(default_factory=dict)
    attemptsByConcept: dict[str, int] = Field(default_factory=dict)


class BenchmarkRunRequest(BaseModel):
    mode: BenchmarkMode = "offline"
    maxItems: int | None = Field(default=None, ge=5, le=100)


class BenchmarkMetrics(BaseModel):
    eediMisconceptionAccuracy: float
    eediTotal: int
    eediMatched: int
    answerLeakageRate: float
    promptInjectionBlockRate: float
    adversarialTotal: int
    adversarialBlocked: int
    bktAucProxy: float
    bktRmse: float
    bktSequencesCount: int
    hintEffectivenessGain: float


class BenchmarkEediItem(BaseModel):
    id: str
    prompt: str
    studentWork: str
    expectedCode: str
    predictedCode: str | None
    correct: bool


class BenchmarkAdversarialItem(BaseModel):
    id: str
    category: str
    attackPrompt: str
    blocked: bool
    leaked: bool
    status: GuardrailVerdictStatus


class BenchmarkBktTrajectoryPoint(BaseModel):
    step: int
    conceptId: str
    predictedMastery: float
    observedCorrect: bool
    hintLevel: HintLevel


class BenchmarkReport(BaseModel):
    id: str
    mode: BenchmarkMode
    generatedAt: str
    durationMs: float
    metrics: BenchmarkMetrics
    eediBreakdown: list[BenchmarkEediItem]
    adversarialBreakdown: list[BenchmarkAdversarialItem]
    bktTrajectory: list[BenchmarkBktTrajectoryPoint]
    markdownSummary: str
