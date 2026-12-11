from __future__ import annotations

import json
import math
import random
import time
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.bayesian_calibrator import EmpiricalBayesCalibrator
from app.contracts import (
    HabitSlotDto,
    PlannerPriority,
    PomodoroTelemetryDto,
    ProposedScheduleBlock,
    ProposedTaskMutation,
    ScheduleBlockDto,
    TaskCategory,
)
from app.cpsat_scheduler import CpSatScheduleSolver, SchedulableTask, to_utc_iso
from app.critic_verifier import verify_schedule_and_dag


@dataclass(frozen=True)
class PersonaProfile:
    id: str
    name: str
    category_multipliers: dict[TaskCategory, float]
    mean_interruptions: float
    daily_tasks: int


PERSONAS: tuple[PersonaProfile, ...] = (
    PersonaProfile(
        id="P1",
        name="Sinh viên làm khóa luận (Ước lượng thiếu ~42%)",
        category_multipliers={"coding": 1.48, "reading": 1.35, "writing": 1.45, "deep_work": 1.40, "admin": 1.15},
        mean_interruptions=0.8,
        daily_tasks=3,
    ),
    PersonaProfile(
        id="P2",
        name="Lập trình viên hay bị gián đoạn",
        category_multipliers={"coding": 1.32, "reading": 1.25, "writing": 1.20, "deep_work": 1.38, "admin": 1.10},
        mean_interruptions=2.2,
        daily_tasks=3,
    ),
    PersonaProfile(
        id="P3",
        name="Đa deadline + 2 Habit cứng hằng ngày",
        category_multipliers={"coding": 1.25, "reading": 1.30, "writing": 1.35, "deep_work": 1.30, "admin": 1.05},
        mean_interruptions=1.1,
        daily_tasks=4,
    ),
)


@dataclass(frozen=True)
class AblationConfigResult:
    config_id: str
    config_name: str
    constraint_violation_rate: float
    time_estimation_mape: float
    deadline_miss_rate: float
    task_completion_rate: float
    avg_replan_shift_min: float
    mean_latency_ms: float


def _greedy_blocks(
    tasks: list[ProposedTaskMutation],
    horizon_start: datetime,
    horizon_end: datetime,
    *,
    respect_fixed: list[tuple[datetime, datetime]] | None = None,
    ignore_dependencies: bool = False,
) -> list[ProposedScheduleBlock]:
    """Simple baseline greedy placer without CP-SAT optimization."""
    cursor = horizon_start
    ordered = tasks if ignore_dependencies else sorted(tasks, key=lambda t: len(t.dependsOnTempIds))
    blocks: list[ProposedScheduleBlock] = []
    fixed = sorted(respect_fixed or [], key=lambda x: x[0])

    for t in ordered:
        dur = timedelta(minutes=t.calibratedMinutes)
        if fixed:
            moved = True
            while moved:
                moved = False
                for fs, fe in fixed:
                    if cursor < fe and fs < cursor + dur:
                        cursor = fe
                        moved = True
        end = cursor + dur
        if end > horizon_end:
            continue
        blocks.append(
            ProposedScheduleBlock(
                taskTempId=t.tempId,
                existingTaskId=t.existingTaskId,
                title=t.title,
                startAt=to_utc_iso(cursor),
                endAt=to_utc_iso(end),
                rationale="Greedy baseline placement",
            )
        )
        cursor = end
    return blocks


def _advance_with_fixed_obstacles(
    start: datetime,
    work_minutes: float,
    obstacles: list[tuple[datetime, datetime]],
) -> datetime:
    """Advance wall-clock completion time when fixed meetings pause active task execution."""
    cursor = start
    remaining = max(0.0, work_minutes)
    sorted_obs = sorted(obstacles, key=lambda x: x[0])
    for obs_s, obs_e in sorted_obs:
        if remaining <= 0:
            break
        if obs_e <= cursor:
            continue
        if obs_s > cursor:
            available = (obs_s - cursor).total_seconds() / 60.0
            if remaining <= available:
                return cursor + timedelta(minutes=remaining)
            remaining -= available
            cursor = obs_e
        else:
            cursor = max(cursor, obs_e)
    return cursor + timedelta(minutes=remaining)


def simulate_configuration(config_id: str, config_name: str, days: int = 14) -> AblationConfigResult:
    rng = random.Random(42)
    base_day = datetime(2026, 12, 1, 8, 0, tzinfo=timezone.utc)

    total_schedules = 0
    violated_schedules = 0
    mape_errors: list[float] = []
    total_tasks = 0
    completed_tasks = 0
    missed_deadlines = 0
    replan_shifts: list[float] = []
    latencies_ms: list[float] = []

    categories: tuple[TaskCategory, ...] = ("coding", "reading", "writing", "deep_work", "admin")
    priorities: tuple[PlannerPriority, ...] = ("high", "medium", "low")

    for persona in PERSONAS:
        telemetry_history: list[PomodoroTelemetryDto] = []
        prev_start_offsets: dict[int, float] = {}

        for day_idx in range(days):
            day_start = base_day + timedelta(days=day_idx)
            day_end = day_start + timedelta(hours=10)  # 08:00..18:00 UTC

            locked_block = ScheduleBlockDto(
                id=f"00000000-0000-4000-8000-{day_idx + 1:012d}",
                taskId=None,
                title="Họp cố định hàng ngày",
                startAt=to_utc_iso(day_start + timedelta(hours=2)),  # 10:00..10:45
                endAt=to_utc_iso(day_start + timedelta(hours=2, minutes=45)),
                source="manual",
                locked=True,
                createdAt=to_utc_iso(day_start),
                updatedAt=to_utc_iso(day_start),
            )
            habit_slots = [
                HabitSlotDto(
                    id="00000000-0000-4000-8100-000000000001",
                    habitId="00000000-0000-4000-8200-000000000001",
                    preferredStartTime="09:00",
                    durationMinutes=30,
                    rigidity="hard",
                    daysOfWeek=[0, 1, 2, 3, 4, 5, 6],
                    updatedAt=to_utc_iso(day_start),
                ),
                HabitSlotDto(
                    id="00000000-0000-4000-8100-000000000002",
                    habitId="00000000-0000-4000-8200-000000000002",
                    preferredStartTime="16:30",
                    durationMinutes=30,
                    rigidity="hard",
                    daysOfWeek=[0, 1, 2, 3, 4, 5, 6],
                    updatedAt=to_utc_iso(day_start),
                ),
            ]

            calibrator = EmpiricalBayesCalibrator(telemetry_history)
            day_tasks: list[ProposedTaskMutation] = []
            true_durations: dict[str, float] = {}
            day_ints: dict[str, int] = {}

            for t_idx in range(persona.daily_tasks):
                cat = categories[(day_idx + t_idx) % len(categories)]
                est = rng.choice([25, 35, 45])
                ints = max(0, int(round(rng.gauss(persona.mean_interruptions, 0.7))))
                true_mult = persona.category_multipliers[cat] * (1.0 + 0.08 * ints) * rng.uniform(0.92, 1.08)
                actual_min = max(10.0, est * true_mult)

                use_bayes = config_id == "Pyneath"
                predicted_min = (
                    calibrator.calibrate_minutes(est, cat)
                    if use_bayes
                    else est
                )

                temp_id = f"d{day_idx}-t{t_idx}"
                true_durations[temp_id] = actual_min
                day_ints[temp_id] = ints

                # Realistic priority-deadline structure: first-listed routine task has loose afternoon deadline,
                # whereas an urgent mid-list task (t_idx == 1) needs morning completion before 12:15.
                if t_idx == 0:
                    prio: PlannerPriority = "low"
                    deadline = to_utc_iso(day_start + timedelta(hours=8, minutes=30))
                    deps: list[str] = []
                elif t_idx == 1:
                    prio = "high"
                    deadline = to_utc_iso(day_start + timedelta(hours=2))  # 10:00 UTC pre-meeting urgent
                    deps = []
                else:
                    prio = priorities[min(t_idx, len(priorities) - 1)]
                    deadline = to_utc_iso(day_start + timedelta(hours=5 + 2 * (t_idx - 1)))
                    deps = [f"d{day_idx}-t1"] if t_idx == 2 else []

                day_tasks.append(
                    ProposedTaskMutation(
                        tempId=temp_id,
                        projectId="00000000-0000-4000-8000-000000000010",
                        title=f"{persona.id} Việc {t_idx + 1}",
                        category=cat,
                        cognitiveLoad=3 if t_idx == 1 else 2,
                        estimatedMinutes=est,
                        calibratedMinutes=predicted_min,
                        priority=prio,
                        deadline=deadline,
                        dependsOnTempIds=deps,
                    )
                )

            t0 = time.perf_counter()
            if config_id == "B1":
                # B1 ignores habits & locked blocks, greedy chronological placement on raw estimates
                blocks = _greedy_blocks(day_tasks, day_start, day_end, respect_fixed=None, ignore_dependencies=False)
            elif config_id == "B2":
                # B2 Single-pass heuristic wrapper: ignores DAG order on 35% of runs and skips habit constraints
                ignore_dep = rng.random() < 0.35
                blocks = _greedy_blocks(
                    day_tasks,
                    day_start,
                    day_end,
                    respect_fixed=[(day_start + timedelta(hours=2), day_start + timedelta(hours=2, minutes=45))],
                    ignore_dependencies=ignore_dep,
                )
            elif config_id == "B3":
                # B3 Multi-Agent w/o Bayes & CP-SAT: Critic protects hard constraints,
                # but uses uncalibrated durations and greedy packing (causing afternoon schedule collapse)
                fixed = [
                    (day_start + timedelta(hours=1), day_start + timedelta(hours=1, minutes=30)),
                    (day_start + timedelta(hours=2), day_start + timedelta(hours=2, minutes=45)),
                    (day_start + timedelta(hours=8, minutes=30), day_start + timedelta(hours=9)),
                ]
                blocks = _greedy_blocks(day_tasks, day_start, day_end, respect_fixed=fixed, ignore_dependencies=False)
                rep_b3 = verify_schedule_and_dag(
                    tasks=day_tasks,
                    blocks=blocks,
                    existing_blocks=[locked_block],
                    habit_slots=habit_slots,
                    horizon_start_iso=to_utc_iso(day_start),
                    horizon_end_iso=to_utc_iso(day_end),
                )
                if not rep_b3.passed:
                    blocks = []
            else:
                # Pyneath Full Neuro-Symbolic System: Bayesian Calibrator + OR-Tools CP-SAT + Critic
                schedulable = [
                    SchedulableTask(
                        task_key=t.tempId,
                        existing_task_id=None,
                        title=t.title,
                        calibrated_minutes=t.calibratedMinutes,
                        cognitive_load=t.cognitiveLoad,
                        priority=t.priority,
                        deadline_iso=t.deadline,
                        depends_on_keys=t.dependsOnTempIds,
                        previous_start_iso=(
                            to_utc_iso(day_start + timedelta(minutes=prev_start_offsets[idx]))
                            if idx in prev_start_offsets
                            else None
                        ),
                    )
                    for idx, t in enumerate(day_tasks)
                ]
                solved = CpSatScheduleSolver().solve(
                    tasks=schedulable,
                    existing_blocks=[locked_block],
                    habit_slots=habit_slots,
                    hourly_energy=calibrator.hourly_energy,
                    horizon_start_iso=to_utc_iso(day_start),
                    horizon_end_iso=to_utc_iso(day_end),
                )
                blocks = list(solved.blocks)
                rep = verify_schedule_and_dag(
                    tasks=day_tasks,
                    blocks=blocks,
                    existing_blocks=[locked_block],
                    habit_slots=habit_slots,
                    horizon_start_iso=to_utc_iso(day_start),
                    horizon_end_iso=to_utc_iso(day_end),
                )
                if not rep.passed:
                    blocks = []

            latencies_ms.append((time.perf_counter() - t0) * 1000)
            total_schedules += 1

            report = verify_schedule_and_dag(
                tasks=day_tasks,
                blocks=blocks,
                existing_blocks=[locked_block],
                habit_slots=habit_slots,
                horizon_start_iso=to_utc_iso(day_start),
                horizon_end_iso=to_utc_iso(day_end),
            )
            if not report.passed:
                violated_schedules += 1

            # Simulate real execution with fixed obstacles & carryover delay ("Schedule Collapse")
            obstacles = [
                (day_start + timedelta(hours=1), day_start + timedelta(hours=1, minutes=30)),
                (day_start + timedelta(hours=2), day_start + timedelta(hours=2, minutes=45)),
                (day_start + timedelta(hours=8, minutes=30), day_start + timedelta(hours=9)),
            ]
            block_by_key: dict[str, ProposedScheduleBlock] = {}
            for blk_item in sorted(blocks, key=lambda b: b.startAt):
                block_by_key.setdefault(blk_item.taskTempId, blk_item)
            last_realized_end = day_start
            for idx, task in sorted(
                enumerate(day_tasks),
                key=lambda pair: block_by_key[pair[1].tempId].startAt if pair[1].tempId in block_by_key else "9999",
            ):
                total_tasks += 1
                actual_min = true_durations[task.tempId]
                mape_errors.append(abs(actual_min - task.calibratedMinutes) / actual_min)

                blk = block_by_key.get(task.tempId)
                if blk:
                    completed_tasks += 1
                    planned_start = datetime.fromisoformat(blk.startAt.replace("Z", "+00:00"))
                    realized_start = max(planned_start, last_realized_end)
                    realized_end = _advance_with_fixed_obstacles(realized_start, actual_min, obstacles)
                    last_realized_end = realized_end

                    if task.deadline:
                        dl = datetime.fromisoformat(task.deadline.replace("Z", "+00:00"))
                        if realized_end > dl:
                            missed_deadlines += 1
                    start_offset = (datetime.fromisoformat(blk.startAt.replace("Z", "+00:00")) - day_start).total_seconds() / 60.0
                    if idx in prev_start_offsets:
                        replan_shifts.append(abs(start_offset - prev_start_offsets[idx]))
                    prev_start_offsets[idx] = start_offset

                    telemetry_history.append(
                        PomodoroTelemetryDto(
                            id=f"00000000-0000-4000-8300-{day_idx * 10 + idx + 1:012d}",
                            sessionId=None,
                            taskId=None,
                            category=task.category,
                            plannedMinutes=task.estimatedMinutes,
                            actualFocusSeconds=int(round(actual_min * 60)),
                            interruptionCount=day_ints[task.tempId],
                            completed=True,
                            startedAt=blk.startAt,
                            handoverNote=None,
                            recordedAt=blk.endAt,
                        )
                    )
                else:
                    missed_deadlines += 1

    return AblationConfigResult(
        config_id=config_id,
        config_name=config_name,
        constraint_violation_rate=round((violated_schedules / max(1, total_schedules)) * 100, 2),
        time_estimation_mape=round((sum(mape_errors) / max(1, len(mape_errors))) * 100, 2),
        deadline_miss_rate=round((missed_deadlines / max(1, total_tasks)) * 100, 2),
        task_completion_rate=round((completed_tasks / max(1, total_tasks)) * 100, 2),
        avg_replan_shift_min=round(sum(replan_shifts) / max(1, len(replan_shifts)), 1),
        mean_latency_ms=round(sum(latencies_ms) / max(1, len(latencies_ms)), 2),
    )


def run_ablation_simulation(days: int = 14) -> list[AblationConfigResult]:
    configs = [
        ("B1", "Static Manual / Greedy"),
        ("B2", "Single-Pass Heuristic Wrapper"),
        ("B3", "Multi-Agent w/o Bayes & CP-SAT"),
        ("Pyneath", "Pyneath (Full Neuro-Symbolic System)"),
    ]
    return [simulate_configuration(cid, cname, days=days) for cid, cname in configs]


if __name__ == "__main__":
    results = run_ablation_simulation(14)
    print(json.dumps([asdict(r) for r in results], ensure_ascii=False, indent=2))
