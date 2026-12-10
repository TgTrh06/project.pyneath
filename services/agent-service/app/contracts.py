from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

TaskCategory = Literal["coding", "reading", "writing", "deep_work", "admin"]
CognitiveLoad = Literal[1, 2, 3]
ProjectStatus = Literal["active", "completed", "archived"]
TaskDagStatus = Literal["todo", "in_progress", "blocked", "done"]
PlannerPriority = Literal["low", "medium", "high"]
HabitRigidity = Literal["hard", "soft"]
ScheduleBlockSource = Literal["manual", "cpsat"]
AgentNodeName = Literal[
    "supervisor",
    "rag_decomposer",
    "bayesian_calibrator",
    "cpsat_optimizer",
    "habit_focus_coach",
    "critic_verifier",
]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ProjectDto(StrictModel):
    id: str
    title: str
    goal: str | None = None
    deadline: str | None = None
    status: ProjectStatus
    createdAt: str
    updatedAt: str


class TaskNodeDto(StrictModel):
    id: str
    projectId: str
    title: str
    description: str | None = None
    category: TaskCategory
    cognitiveLoad: CognitiveLoad
    estimatedMinutes: int = Field(ge=5, le=600)
    calibratedMinutes: int | None = Field(default=None, ge=5, le=600)
    priority: PlannerPriority
    status: TaskDagStatus
    deadline: str | None = None
    dependsOnTaskIds: list[str]
    createdAt: str
    updatedAt: str


class ScheduleBlockDto(StrictModel):
    id: str
    taskId: str | None = None
    title: str
    startAt: str
    endAt: str
    source: ScheduleBlockSource
    locked: bool
    createdAt: str
    updatedAt: str


class HabitSlotDto(StrictModel):
    id: str
    habitId: str
    preferredStartTime: str | None = None
    durationMinutes: int = Field(ge=5, le=240)
    rigidity: HabitRigidity
    daysOfWeek: list[int] = Field(min_length=1, max_length=7)
    updatedAt: str


class PomodoroTelemetryDto(StrictModel):
    id: str
    sessionId: str | None = None
    taskId: str | None = None
    category: TaskCategory
    plannedMinutes: int = Field(ge=1, le=180)
    actualFocusSeconds: int = Field(ge=0, le=21600)
    interruptionCount: int = Field(ge=0, le=100)
    completed: bool
    startedAt: str
    handoverNote: str | None = None
    recordedAt: str


class AgentRagChunkInput(StrictModel):
    documentId: str
    title: str = Field(max_length=200)
    content: str = Field(max_length=4000)
    score: float


class AgentWorkspaceSnapshot(StrictModel):
    accountId: str
    projectId: str | None = None
    userPrompt: str = Field(min_length=1, max_length=4000)
    horizonStart: str
    horizonEnd: str
    projects: list[ProjectDto]
    tasks: list[TaskNodeDto]
    scheduleBlocks: list[ScheduleBlockDto]
    habitSlots: list[HabitSlotDto]
    telemetry: list[PomodoroTelemetryDto]
    ragChunks: list[AgentRagChunkInput]

    @model_validator(mode="after")
    def validate_horizon(self) -> "AgentWorkspaceSnapshot":
        start = datetime.fromisoformat(self.horizonStart.replace("Z", "+00:00"))
        end = datetime.fromisoformat(self.horizonEnd.replace("Z", "+00:00"))
        if end <= start:
            raise ValueError("horizonEnd must be after horizonStart")
        return self


class AgentTraceEvent(StrictModel):
    node: AgentNodeName
    status: Literal["started", "completed", "retry", "failed"]
    summary: str = Field(max_length=500)
    loopIteration: int = Field(ge=1, le=10)
    durationMs: int = Field(ge=0)
    timestamp: str


class ProposedTaskMutation(StrictModel):
    tempId: str = Field(min_length=1, max_length=64)
    existingTaskId: str | None = None
    projectId: str
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    category: TaskCategory
    cognitiveLoad: CognitiveLoad
    estimatedMinutes: int = Field(ge=5, le=600)
    calibratedMinutes: int = Field(ge=5, le=600)
    priority: PlannerPriority
    deadline: str | None = None
    dependsOnTempIds: list[str] = Field(max_length=20)


class ProposedScheduleBlock(StrictModel):
    taskTempId: str = Field(min_length=1, max_length=64)
    existingTaskId: str | None = None
    title: str = Field(min_length=1, max_length=200)
    startAt: str
    endAt: str
    rationale: str = Field(max_length=400)

    @model_validator(mode="after")
    def validate_times(self) -> "ProposedScheduleBlock":
        start = datetime.fromisoformat(self.startAt.replace("Z", "+00:00"))
        end = datetime.fromisoformat(self.endAt.replace("Z", "+00:00"))
        if end <= start:
            raise ValueError("endAt must be after startAt")
        return self


class PomodoroAdvice(StrictModel):
    recommendedWorkMinutes: int = Field(ge=5, le=90)
    recommendedBreakMinutes: int = Field(ge=3, le=30)
    note: str = Field(max_length=500)


class VerifiedAgentPlan(StrictModel):
    summaryMarkdown: str = Field(min_length=1, max_length=12000)
    tasksToUpsert: list[ProposedTaskMutation] = Field(max_length=50)
    scheduleBlocksToReplace: list[ProposedScheduleBlock] = Field(max_length=100)
    pomodoroAdvice: PomodoroAdvice
    criticPassed: bool
    criticViolationsFixed: int = Field(ge=0)

    @model_validator(mode="after")
    def validate_acyclic_tasks(self) -> "VerifiedAgentPlan":
        adjacency: dict[str, list[str]] = {}
        for task in self.tasksToUpsert:
            if task.tempId in task.dependsOnTempIds:
                raise ValueError("Self-dependency detected in proposed tasks")
            adjacency[task.tempId] = list(task.dependsOnTempIds)

        state: dict[str, int] = {}

        def dfs(node: str) -> None:
            state[node] = 1
            for dep in adjacency.get(node, ()):
                dep_state = state.get(dep, 0)
                if dep_state == 1:
                    raise ValueError("Cyclic dependency detected in tasksToUpsert")
                if dep_state == 0:
                    dfs(dep)
            state[node] = 2

        for node_id in adjacency:
            if state.get(node_id, 0) == 0:
                dfs(node_id)
        return self


class AgentPlanResponse(StrictModel):
    plan: VerifiedAgentPlan
    trace: list[AgentTraceEvent]


class AgentHealth(StrictModel):
    status: Literal["ok"] = "ok"
    service: Literal["pyneath-agent-service"] = "pyneath-agent-service"
    contractVersion: Literal["1.0.0"] = "1.0.0"
    capabilities: list[str]
