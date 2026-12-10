from datetime import datetime
from app.bayesian_calibrator import EmpiricalBayesCalibrator, PRIOR_MU_0
from app.contracts import (
    AgentWorkspaceSnapshot,
    HabitSlotDto,
    PomodoroTelemetryDto,
    ProjectDto,
    ProposedScheduleBlock,
    ProposedTaskMutation,
    ScheduleBlockDto,
    TaskNodeDto,
)
from app.cpsat_scheduler import CpSatScheduleSolver, SchedulableTask, parse_utc
from app.critic_verifier import verify_schedule_and_dag
from app.pipeline import run_neuro_symbolic_pipeline


def _telemetry(
    idx: int,
    *,
    category: str = "coding",
    planned: int = 25,
    actual_sec: int = 2700,
    ints: int = 0,
    completed: bool = True,
    started_at: str = "2026-12-09T09:00:00Z",
) -> PomodoroTelemetryDto:
    return PomodoroTelemetryDto(
        id=f"00000000-0000-4000-8000-0000000010{idx:02d}",
        sessionId=None,
        taskId=None,
        category=category,  # type: ignore[arg-type]
        plannedMinutes=planned,
        actualFocusSeconds=actual_sec,
        interruptionCount=ints,
        completed=completed,
        startedAt=started_at,
        handoverNote=None,
        recordedAt=started_at,
    )


def test_bayesian_cold_start_convergence_and_right_censoring_guard() -> None:
    # Cold start falls back to prior mu_0=1.15
    cold = EmpiricalBayesCalibrator([])
    assert cold.category_stats["coding"].posterior_multiplier == PRIOR_MU_0
    assert cold.calibrate_minutes(25, "coding") >= 29

    # Systematic 1.8x underestimation + 1 interruption/session
    samples = [_telemetry(i, category="coding", planned=25, actual_sec=2700, ints=1) for i in range(10)]
    # Add 5 abandoned short sessions (completed=False, 5 min < 25 min): MUST NOT pull ratio downward!
    abandoned = [
        _telemetry(20 + i, category="coding", planned=25, actual_sec=300, ints=0, completed=False)
        for i in range(5)
    ]
    cal = EmpiricalBayesCalibrator(samples + abandoned)
    # Mean ratio of completed 10 sessions is 1.8, shrinkage (10*1.8 + 3*1.15)/13 = 1.65
    assert cal.category_stats["coding"].sample_count == 10
    assert cal.category_stats["coding"].posterior_multiplier > 1.60
    assert cal.calibrate_minutes(30, "coding") > 50


def test_cpsat_respects_dag_precedence_locked_blocks_and_hard_habits() -> None:
    cal = EmpiricalBayesCalibrator(
        [_telemetry(i, started_at="2026-12-09T10:00:00Z", ints=0, completed=True) for i in range(4)]
    )
    tasks = [
        SchedulableTask(
            task_key="t1",
            existing_task_id=None,
            title="Bước 1: Đọc spec",
            calibrated_minutes=30,
            cognitive_load=2,
            priority="high",
            deadline_iso="2026-12-10T14:00:00Z",
            depends_on_keys=[],
        ),
        SchedulableTask(
            task_key="t2",
            existing_task_id=None,
            title="Bước 2: Code lõi",
            calibrated_minutes=45,
            cognitive_load=3,
            priority="high",
            deadline_iso="2026-12-10T14:00:00Z",
            depends_on_keys=["t1"],
        ),
        SchedulableTask(
            task_key="t3",
            existing_task_id=None,
            title="Bước 3: Viết test",
            calibrated_minutes=25,
            cognitive_load=2,
            priority="medium",
            deadline_iso="2026-12-10T14:00:00Z",
            depends_on_keys=["t2"],
        ),
    ]
    locked = [
        ScheduleBlockDto(
            id="00000000-0000-4000-8000-000000002001",
            taskId=None,
            title="Họp cố định",
            startAt="2026-12-10T08:30:00Z",
            endAt="2026-12-10T09:00:00Z",
            source="manual",
            locked=True,
            createdAt="2026-12-10T00:00:00Z",
            updatedAt="2026-12-10T00:00:00Z",
        )
    ]
    hard_habit = [
        HabitSlotDto(
            id="00000000-0000-4000-8000-000000003001",
            habitId="00000000-0000-4000-8000-000000004001",
            preferredStartTime="09:30",
            durationMinutes=30,
            rigidity="hard",
            daysOfWeek=[0, 1, 2, 3, 4, 5, 6],
            updatedAt="2026-12-10T00:00:00Z",
        )
    ]

    result = CpSatScheduleSolver().solve(
        tasks=tasks,
        existing_blocks=locked,
        habit_slots=hard_habit,
        hourly_energy=cal.hourly_energy,
        horizon_start_iso="2026-12-10T08:00:00Z",
        horizon_end_iso="2026-12-10T14:00:00Z",
    )

    assert result.scheduled_task_keys == {"t1", "t2", "t3"}
    by_key = {b.taskTempId: b for b in result.blocks}
    assert parse_utc(by_key["t1"].endAt) <= parse_utc(by_key["t2"].startAt)
    assert parse_utc(by_key["t2"].endAt) <= parse_utc(by_key["t3"].startAt)

    mutations = [
        ProposedTaskMutation(
            tempId=t.task_key,
            projectId="00000000-0000-4000-8000-000000000010",
            title=t.title,
            category="coding",
            cognitiveLoad=t.cognitive_load,  # type: ignore[arg-type]
            estimatedMinutes=t.calibrated_minutes,
            calibratedMinutes=t.calibrated_minutes,
            priority=t.priority,
            dependsOnTempIds=t.depends_on_keys,
        )
        for t in tasks
    ]
    report = verify_schedule_and_dag(
        tasks=mutations,
        blocks=result.blocks,
        existing_blocks=locked,
        habit_slots=hard_habit,
        horizon_start_iso="2026-12-10T08:00:00Z",
        horizon_end_iso="2026-12-10T14:00:00Z",
    )
    assert report.passed is True, report.violations


def test_cpsat_replan_stability_and_oversubscribed_horizon() -> None:
    cal = EmpiricalBayesCalibrator([])
    # Task A had previous start at 10:00; Task B has no previous slot; A should stay anchored near 10:00
    tasks = [
        SchedulableTask(
            task_key="a",
            existing_task_id=None,
            title="Anchor task",
            calibrated_minutes=30,
            cognitive_load=2,
            priority="medium",
            deadline_iso=None,
            depends_on_keys=[],
            previous_start_iso="2026-12-10T10:00:00Z",
        ),
        SchedulableTask(
            task_key="b",
            existing_task_id=None,
            title="Oversized task",
            calibrated_minutes=200,
            cognitive_load=2,
            priority="low",
            deadline_iso=None,
            depends_on_keys=[],
        ),
    ]
    # Horizon only 90 minutes -> A (30m) fits, B (200m) gracefully remains unscheduled
    result = CpSatScheduleSolver().solve(
        tasks=tasks,
        existing_blocks=[],
        habit_slots=[],
        hourly_energy=cal.hourly_energy,
        horizon_start_iso="2026-12-10T09:30:00Z",
        horizon_end_iso="2026-12-10T11:00:00Z",
    )
    assert result.scheduled_task_keys == {"a"}
    assert result.unscheduled_task_keys == ["b"]
    assert result.blocks[0].startAt == "2026-12-10T10:00:00Z"


def test_critic_verifier_catches_overlap_and_inverted_dag() -> None:
    tasks = [
        ProposedTaskMutation(
            tempId="t1",
            projectId="p1",
            title="First",
            category="reading",
            cognitiveLoad=1,
            estimatedMinutes=25,
            calibratedMinutes=25,
            priority="medium",
            dependsOnTempIds=[],
        ),
        ProposedTaskMutation(
            tempId="t2",
            projectId="p1",
            title="Second",
            category="coding",
            cognitiveLoad=2,
            estimatedMinutes=25,
            calibratedMinutes=25,
            priority="medium",
            dependsOnTempIds=["t1"],
        ),
    ]
    bad_blocks = [
        ProposedScheduleBlock(
            taskTempId="t2",
            title="Second",
            startAt="2026-12-10T08:00:00Z",
            endAt="2026-12-10T08:30:00Z",
            rationale="inverted",
        ),
        ProposedScheduleBlock(
            taskTempId="t1",
            title="First",
            startAt="2026-12-10T08:15:00Z",
            endAt="2026-12-10T08:45:00Z",
            rationale="overlapping",
        ),
    ]
    report = verify_schedule_and_dag(
        tasks=tasks,
        blocks=bad_blocks,
        existing_blocks=[],
        habit_slots=[],
        horizon_start_iso="2026-12-10T08:00:00Z",
        horizon_end_iso="2026-12-10T10:00:00Z",
    )
    assert report.passed is False
    assert len(report.violations) >= 2


def test_full_week2_pipeline_with_existing_dag_and_telemetry() -> None:
    proj = ProjectDto(
        id="00000000-0000-4000-8000-000000000010",
        title="Đồ án Pyneath",
        goal="Xong Tuần 2",
        deadline=None,
        status="active",
        createdAt="2026-12-10T00:00:00Z",
        updatedAt="2026-12-10T00:00:00Z",
    )
    t1 = TaskNodeDto(
        id="00000000-0000-4000-8000-000000000101",
        projectId=proj.id,
        title="Đọc tài liệu OR-Tools",
        description=None,
        category="reading",
        cognitiveLoad=2,
        estimatedMinutes=25,
        calibratedMinutes=None,
        priority="high",
        status="todo",
        deadline=None,
        dependsOnTaskIds=[],
        createdAt="2026-12-10T00:00:00Z",
        updatedAt="2026-12-10T00:00:00Z",
    )
    t2 = TaskNodeDto(
        id="00000000-0000-4000-8000-000000000102",
        projectId=proj.id,
        title="Cài đặt CP-SAT Solver",
        description=None,
        category="coding",
        cognitiveLoad=3,
        estimatedMinutes=40,
        calibratedMinutes=None,
        priority="high",
        status="todo",
        deadline="2026-12-10T13:00:00Z",
        dependsOnTaskIds=[t1.id],
        createdAt="2026-12-10T00:00:00Z",
        updatedAt="2026-12-10T00:00:00Z",
    )
    snapshot = AgentWorkspaceSnapshot(
        accountId="00000000-0000-4000-8000-000000000001",
        projectId=proj.id,
        userPrompt="Xếp lịch làm 2 task hôm nay",
        horizonStart="2026-12-10T08:00:00Z",
        horizonEnd="2026-12-10T14:00:00Z",
        projects=[proj],
        tasks=[t1, t2],
        scheduleBlocks=[],
        habitSlots=[],
        telemetry=[_telemetry(i, category="coding", planned=25, actual_sec=2100, ints=0) for i in range(4)],
        ragChunks=[],
    )

    resp = run_neuro_symbolic_pipeline(snapshot)
    assert resp.plan.criticPassed is True
    assert resp.plan.criticViolationsFixed == 0
    assert len(resp.plan.tasksToUpsert) == 2
    assert len(resp.plan.scheduleBlocksToReplace) >= 2
    assert "Hiệu chỉnh Bayes" in resp.plan.summaryMarkdown
    # Verify t2 calibrated > estimated due to 1.4x coding telemetry ratio
    t2_mut = next(m for m in resp.plan.tasksToUpsert if m.existingTaskId == t2.id)
    assert t2_mut.calibratedMinutes > t2.estimatedMinutes
