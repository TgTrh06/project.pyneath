from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from .contracts import HabitSlotDto, ProposedScheduleBlock, ProposedTaskMutation, ScheduleBlockDto
from .cpsat_scheduler import SLOT_MINUTES, expand_habit_occurrences, parse_utc


@dataclass(frozen=True)
class CriticReport:
    passed: bool
    violations: list[str]


def verify_schedule_and_dag(
    tasks: list[ProposedTaskMutation],
    blocks: list[ProposedScheduleBlock],
    existing_blocks: list[ScheduleBlockDto],
    habit_slots: list[HabitSlotDto],
    horizon_start_iso: str,
    horizon_end_iso: str,
) -> CriticReport:
    """Independent deterministic verifier checking DAG acyclicity, bounds, NoOverlap, and DAG temporal order."""
    violations: list[str] = []
    h_start = parse_utc(horizon_start_iso)
    h_end = parse_utc(horizon_end_iso)

    # 1. DAG acyclicity
    adjacency: dict[str, list[str]] = {t.tempId: list(t.dependsOnTempIds) for t in tasks}
    visit_state: dict[str, int] = {}

    def dfs(node: str) -> bool:
        visit_state[node] = 1
        for dep in adjacency.get(node, ()):
            if dep == node or visit_state.get(dep) == 1:
                return False
            if visit_state.get(dep, 0) == 0 and not dfs(dep):
                return False
        visit_state[node] = 2
        return True

    for node_id in adjacency:
        if visit_state.get(node_id, 0) == 0 and not dfs(node_id):
            violations.append("DAG contains a dependency cycle.")
            break

    # 2. Horizon bounds & pairwise overlap on proposed blocks
    intervals: list[tuple[datetime, datetime, str]] = []
    for blk in blocks:
        b_start = parse_utc(blk.startAt)
        b_end = parse_utc(blk.endAt)
        if b_start < h_start or b_end > h_end or b_end <= b_start:
            violations.append(f"Block '{blk.title}' falls outside scheduling horizon.")
        intervals.append((b_start, b_end, f"task:{blk.title}"))

    # Fixed locked blocks
    fixed_intervals: list[tuple[datetime, datetime, str]] = []
    for blk in existing_blocks:
        if not blk.locked:
            continue
        b_start = max(h_start, parse_utc(blk.startAt))
        b_end = min(h_end, parse_utc(blk.endAt))
        if b_end > b_start:
            fixed_intervals.append((b_start, b_end, f"locked:{blk.title}"))

    # Hard habit slots (excluding those pre-empted by a locked block, matching solver rule)
    hard_habits = [h for h in habit_slots if h.rigidity == "hard"]
    from datetime import timedelta

    for slot, s_idx, e_idx in expand_habit_occurrences(hard_habits, h_start, h_end):
        occ_start = h_start + timedelta(minutes=s_idx * SLOT_MINUTES)
        occ_end = h_start + timedelta(minutes=e_idx * SLOT_MINUTES)
        if any(occ_start < f_end and f_start < occ_end for f_start, f_end, _ in fixed_intervals):
            continue
        fixed_intervals.append((occ_start, occ_end, f"habit_hard:{slot.habitId}"))

    # Check proposed vs proposed
    sorted_proposed = sorted(intervals, key=lambda x: x[0])
    for i in range(len(sorted_proposed) - 1):
        if sorted_proposed[i][1] > sorted_proposed[i + 1][0]:
            violations.append(
                f"Overlap between '{sorted_proposed[i][2]}' and '{sorted_proposed[i + 1][2]}'."
            )

    # Check proposed vs locked/hard-habit intervals
    for p_start, p_end, p_label in sorted_proposed:
        for f_start, f_end, f_label in fixed_intervals:
            if p_start < f_end and f_start < p_end:
                violations.append(f"'{p_label}' overlaps fixed interval '{f_label}'.")

    # 3. DAG temporal precedence among scheduled tasks
    task_span: dict[str, tuple[datetime, datetime]] = {}
    for blk in blocks:
        b_start = parse_utc(blk.startAt)
        b_end = parse_utc(blk.endAt)
        if blk.taskTempId not in task_span:
            task_span[blk.taskTempId] = (b_start, b_end)
        else:
            prev_s, prev_e = task_span[blk.taskTempId]
            task_span[blk.taskTempId] = (min(prev_s, b_start), max(prev_e, b_end))

    for task in tasks:
        if task.tempId not in task_span:
            continue
        u_start, _ = task_span[task.tempId]
        for dep_id in task.dependsOnTempIds:
            if dep_id not in task_span:
                violations.append(f"Task '{task.title}' scheduled without prerequisite '{dep_id}'.")
            else:
                _, dep_end = task_span[dep_id]
                if dep_end > u_start:
                    violations.append(f"Task '{task.title}' starts before prerequisite '{dep_id}' ends.")

    return CriticReport(passed=len(violations) == 0, violations=violations)
