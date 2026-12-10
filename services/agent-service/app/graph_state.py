from __future__ import annotations

from typing import Callable, Literal, TypedDict
from .bayesian_calibrator import EmpiricalBayesCalibrator
from .contracts import (
    AgentTraceEvent,
    AgentWorkspaceSnapshot,
    PomodoroAdvice,
    ProposedScheduleBlock,
    ProposedTaskMutation,
)

RouteMode = Literal["replan_existing", "decompose"]
RetryTarget = Literal["rag_decomposer", "cpsat_optimizer"]

DecomposerFn = Callable[
    [AgentWorkspaceSnapshot, EmpiricalBayesCalibrator, list[str], int],
    tuple[list[ProposedTaskMutation], dict[str, str | None]],
]


class AgentGraphState(TypedDict, total=False):
    snapshot: AgentWorkspaceSnapshot
    route_mode: RouteMode
    loop_iteration: int
    max_loops: int
    critic_feedback: list[str]
    retry_target: RetryTarget | None
    calibrator: EmpiricalBayesCalibrator
    proposed_tasks: list[ProposedTaskMutation]
    prev_starts: dict[str, str | None]
    proposed_blocks: list[ProposedScheduleBlock]
    scheduled_keys: set[str]
    unscheduled_keys: list[str]
    solver_status: str
    pomodoro_advice: PomodoroAdvice
    critic_passed: bool
    violations_fixed: int
    trace: list[AgentTraceEvent]
    latest_events: list[AgentTraceEvent]
