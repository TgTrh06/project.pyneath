from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from ortools.sat.python import cp_model
from .contracts import (
    HabitSlotDto,
    PlannerPriority,
    ProposedScheduleBlock,
    ScheduleBlockDto,
)

SLOT_MINUTES = 5
MAX_HORIZON_SLOTS = 14 * 24 * 12  # 14 days at 5-minute granularity


def parse_utc(iso: str) -> datetime:
    dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def to_utc_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def split_task_chunks(minutes: int) -> list[int]:
    """Split tasks > 60 min into manageable Pomodoro-compatible blocks."""
    if minutes <= 60:
        return [max(5, minutes)]
    chunks: list[int] = []
    remaining = minutes
    while remaining > 0:
        if remaining <= 60:
            chunks.append(remaining)
            break
        chunks.append(50)
        remaining -= 50
    if len(chunks) >= 2 and chunks[-1] < 15:
        need = 15 - chunks[-1]
        if chunks[-2] - need >= 25:
            chunks[-2] -= need
            chunks[-1] += need
    return chunks


def expand_habit_occurrences(
    habit_slots: list[HabitSlotDto],
    horizon_start: datetime,
    horizon_end: datetime,
) -> list[tuple[HabitSlotDto, int, int]]:
    """Expand recurring habit slots into clipped [start_slot, end_slot) pairs within the horizon."""
    total_slots = min(MAX_HORIZON_SLOTS, max(0, int((horizon_end - horizon_start).total_seconds() // (SLOT_MINUTES * 60))))
    if total_slots == 0:
        return []

    occurrences: list[tuple[HabitSlotDto, int, int]] = []
    start_date = horizon_start.date()
    end_date = horizon_end.date()
    day_count = (end_date - start_date).days + 1

    for offset in range(day_count):
        day = start_date + timedelta(days=offset)
        # JS Date.getDay(): 0=Sunday..6=Saturday
        js_dow = (day.weekday() + 1) % 7
        for slot in habit_slots:
            if not slot.preferredStartTime or js_dow not in slot.daysOfWeek:
                continue
            hh, mm = map(int, slot.preferredStartTime.split(":"))
            occ_start = datetime(day.year, day.month, day.day, hh, mm, tzinfo=timezone.utc)
            occ_end = occ_start + timedelta(minutes=slot.durationMinutes)
            s_idx = max(0, int(math.floor((occ_start - horizon_start).total_seconds() / (SLOT_MINUTES * 60))))
            e_idx = min(total_slots, int(math.ceil((occ_end - horizon_start).total_seconds() / (SLOT_MINUTES * 60))))
            if e_idx > s_idx:
                occurrences.append((slot, s_idx, e_idx))
    return occurrences


def _overlaps_any(start: int, end: int, ranges: list[tuple[int, int]]) -> bool:
    return any(start < r_end and r_start < end for r_start, r_end in ranges)


@dataclass(frozen=True)
class SchedulableTask:
    task_key: str
    existing_task_id: str | None
    title: str
    calibrated_minutes: int
    cognitive_load: int
    priority: PlannerPriority
    deadline_iso: str | None
    depends_on_keys: list[str]
    previous_start_iso: str | None = None


@dataclass(frozen=True)
class SolverResult:
    blocks: list[ProposedScheduleBlock]
    scheduled_task_keys: set[str]
    unscheduled_task_keys: list[str]
    solver_status: str


class CpSatScheduleSolver:
    """Constraint Programming (OR-Tools CP-SAT) scheduler with DAG precedence, habits, and energy alignment."""

    def solve(
        self,
        tasks: list[SchedulableTask],
        existing_blocks: list[ScheduleBlockDto],
        habit_slots: list[HabitSlotDto],
        hourly_energy: dict[int, float],
        horizon_start_iso: str,
        horizon_end_iso: str,
    ) -> SolverResult:
        horizon_start = parse_utc(horizon_start_iso)
        horizon_end = parse_utc(horizon_end_iso)
        total_slots = min(
            MAX_HORIZON_SLOTS,
            max(0, int((horizon_end - horizon_start).total_seconds() // (SLOT_MINUTES * 60))),
        )
        if total_slots < 1 or not tasks:
            return SolverResult(
                blocks=[],
                scheduled_task_keys=set(),
                unscheduled_task_keys=[t.task_key for t in tasks],
                solver_status="EMPTY",
            )

        model = cp_model.CpModel()
        no_overlap_intervals: list[cp_model.IntervalVar] = []
        fixed_ranges: list[tuple[int, int]] = []
        objective_terms: list[cp_model.LinearExprT] = []

        # 1. Locked existing schedule blocks (hard fixed intervals)
        for idx, blk in enumerate(existing_blocks):
            if not blk.locked:
                continue
            b_start = parse_utc(blk.startAt)
            b_end = parse_utc(blk.endAt)
            s_idx = max(0, int(math.floor((b_start - horizon_start).total_seconds() / (SLOT_MINUTES * 60))))
            e_idx = min(total_slots, int(math.ceil((b_end - horizon_start).total_seconds() / (SLOT_MINUTES * 60))))
            if e_idx > s_idx and not _overlaps_any(s_idx, e_idx, fixed_ranges):
                fixed_ranges.append((s_idx, e_idx))
                no_overlap_intervals.append(
                    model.NewFixedSizeIntervalVar(s_idx, e_idx - s_idx, f"locked_{idx}")
                )

        # 2. Protected habit slots (hard = fixed, soft = optional with penalty)
        for idx, (slot, s_idx, e_idx) in enumerate(expand_habit_occurrences(habit_slots, horizon_start, horizon_end)):
            dur = e_idx - s_idx
            if slot.rigidity == "hard":
                if not _overlaps_any(s_idx, e_idx, fixed_ranges):
                    fixed_ranges.append((s_idx, e_idx))
                    no_overlap_intervals.append(model.NewFixedSizeIntervalVar(s_idx, dur, f"habit_hard_{idx}"))
            else:
                keep_var = model.NewBoolVar(f"habit_soft_keep_{idx}")
                no_overlap_intervals.append(
                    model.NewOptionalFixedSizeIntervalVar(s_idx, dur, keep_var, f"habit_soft_{idx}")
                )
                objective_terms.append(5000 * keep_var)

        # Precompute integer circadian energy scores [0..100] per slot index
        slot_energy = [
            int(round(100 * hourly_energy[(horizon_start + timedelta(minutes=SLOT_MINUTES * s)).hour]))
            for s in range(total_slots + 1)
        ]

        priority_weight = {"low": 1, "medium": 2, "high": 3}

        task_is_scheduled: dict[str, cp_model.IntVar] = {}
        task_start_vars: dict[str, cp_model.IntVar] = {}
        task_end_vars: dict[str, cp_model.IntVar] = {}
        task_chunk_vars: dict[str, list[tuple[cp_model.IntVar, cp_model.IntVar, int]]] = {}

        # 3. Task interval variables (split >60m tasks into sequential Pomodoro chunks)
        for task in tasks:
            chunk_mins = split_task_chunks(task.calibrated_minutes)
            chunk_slots = [max(1, int(math.ceil(m / SLOT_MINUTES))) for m in chunk_mins]
            if sum(chunk_slots) > total_slots:
                # Cannot possibly fit inside this horizon
                unsched = model.NewConstant(0)
                task_is_scheduled[task.task_key] = unsched
                continue

            sched_var = model.NewBoolVar(f"sched_{task.task_key}")
            task_is_scheduled[task.task_key] = sched_var

            chunks: list[tuple[cp_model.IntVar, cp_model.IntVar, int]] = []
            for k, dur_s in enumerate(chunk_slots):
                s_var = model.NewIntVar(0, total_slots - dur_s, f"s_{task.task_key}_{k}")
                e_var = model.NewIntVar(dur_s, total_slots, f"e_{task.task_key}_{k}")
                iv = model.NewOptionalIntervalVar(s_var, dur_s, e_var, sched_var, f"iv_{task.task_key}_{k}")
                no_overlap_intervals.append(iv)
                chunks.append((s_var, e_var, chunk_mins[k]))
                if k > 0:
                    prev_end = chunks[k - 1][1]
                    model.Add(prev_end <= s_var).OnlyEnforceIf(sched_var)

            task_chunk_vars[task.task_key] = chunks
            t_start = chunks[0][0]
            t_end = chunks[-1][1]
            task_start_vars[task.task_key] = t_start
            task_end_vars[task.task_key] = t_end

            prio_w = priority_weight[task.priority]
            objective_terms.append(100_000 * prio_w * sched_var)

            # Energy alignment reward gated by sched_var
            raw_energy = model.NewIntVar(0, 100, f"raw_e_{task.task_key}")
            model.AddElement(t_start, slot_energy, raw_energy)
            gated_energy = model.NewIntVar(0, 100, f"gated_e_{task.task_key}")
            model.Add(gated_energy == raw_energy).OnlyEnforceIf(sched_var)
            model.Add(gated_energy == 0).OnlyEnforceIf(sched_var.Not())
            objective_terms.append(3 * task.cognitive_load * gated_energy)

            # Deadline tardiness penalty
            if task.deadline_iso:
                dl_dt = parse_utc(task.deadline_iso)
                dl_slot = max(0, min(total_slots, int(math.floor((dl_dt - horizon_start).total_seconds() / (SLOT_MINUTES * 60)))))
                tardiness = model.NewIntVar(0, total_slots, f"tard_{task.task_key}")
                model.Add(tardiness >= t_end - dl_slot).OnlyEnforceIf(sched_var)
                model.Add(tardiness == 0).OnlyEnforceIf(sched_var.Not())
                objective_terms.append(-250 * prio_w * tardiness)

            # Re-plan stability penalty (minimize shift from previous start)
            if task.previous_start_iso:
                prev_dt = parse_utc(task.previous_start_iso)
                if horizon_start <= prev_dt <= horizon_end:
                    prev_slot = max(0, min(total_slots, int(round((prev_dt - horizon_start).total_seconds() / (SLOT_MINUTES * 60)))))
                    shift = model.NewIntVar(0, total_slots, f"shift_{task.task_key}")
                    model.Add(shift >= t_start - prev_slot).OnlyEnforceIf(sched_var)
                    model.Add(shift >= prev_slot - t_start).OnlyEnforceIf(sched_var)
                    model.Add(shift == 0).OnlyEnforceIf(sched_var.Not())
                    objective_terms.append(-15 * shift)

            # Early-packing tie-breaker
            tie_start = model.NewIntVar(0, total_slots, f"tie_{task.task_key}")
            model.Add(tie_start == t_start).OnlyEnforceIf(sched_var)
            model.Add(tie_start == 0).OnlyEnforceIf(sched_var.Not())
            objective_terms.append(-1 * tie_start)

        # 4. Global NoOverlap across tasks, locked blocks, and habits
        if no_overlap_intervals:
            model.AddNoOverlap(no_overlap_intervals)

        # 5. DAG Precedence constraints
        for task in tasks:
            if task.task_key not in task_start_vars:
                continue
            for dep_key in task.depends_on_keys:
                if dep_key not in task_is_scheduled:
                    continue
                if dep_key not in task_end_vars:
                    model.Add(task_is_scheduled[task.task_key] == 0)
                else:
                    model.Add(task_is_scheduled[task.task_key] <= task_is_scheduled[dep_key])
                    model.Add(task_end_vars[dep_key] <= task_start_vars[task.task_key]).OnlyEnforceIf(
                        [task_is_scheduled[task.task_key], task_is_scheduled[dep_key]]
                    )

        if objective_terms:
            model.Maximize(sum(objective_terms))

        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 3.0
        solver.parameters.num_search_workers = 2
        status = solver.Solve(model)
        status_name = solver.StatusName(status)

        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return SolverResult(
                blocks=[],
                scheduled_task_keys=set(),
                unscheduled_task_keys=[t.task_key for t in tasks],
                solver_status=status_name,
            )

        blocks: list[ProposedScheduleBlock] = []
        scheduled_keys: set[str] = set()
        unscheduled_keys: list[str] = []

        for task in tasks:
            if task.task_key not in task_chunk_vars or solver.Value(task_is_scheduled[task.task_key]) == 0:
                unscheduled_keys.append(task.task_key)
                continue
            scheduled_keys.add(task.task_key)
            chunks = task_chunk_vars[task.task_key]
            total_chunks = len(chunks)
            for idx, (s_var, e_var, _) in enumerate(chunks):
                s_slot = solver.Value(s_var)
                e_slot = solver.Value(e_var)
                b_start = horizon_start + timedelta(minutes=s_slot * SLOT_MINUTES)
                b_end = horizon_start + timedelta(minutes=e_slot * SLOT_MINUTES)
                title = task.title if total_chunks == 1 else f"{task.title} ({idx + 1}/{total_chunks})"
                e_score = hourly_energy[b_start.hour]
                blocks.append(
                    ProposedScheduleBlock(
                        taskTempId=task.task_key,
                        existingTaskId=task.existing_task_id,
                        title=title[:200],
                        startAt=to_utc_iso(b_start),
                        endAt=to_utc_iso(b_end),
                        rationale=(
                            f"CP-SAT xếp vào khung năng lượng E({b_start.hour:02d}h)={e_score:.2f}, "
                            f"thời lượng hiệu chỉnh {task.calibrated_minutes} phút."
                        ),
                    )
                )

        blocks.sort(key=lambda b: b.startAt)
        return SolverResult(
            blocks=blocks,
            scheduled_task_keys=scheduled_keys,
            unscheduled_task_keys=unscheduled_keys,
            solver_status=status_name,
        )
