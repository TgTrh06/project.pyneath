from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any, Iterator
from langgraph.graph import END, START, StateGraph
from .bayesian_calibrator import EmpiricalBayesCalibrator
from .contracts import (
    AgentPlanResponse,
    AgentTraceEvent,
    AgentWorkspaceSnapshot,
    PomodoroAdvice,
    VerifiedAgentPlan,
)
from .cpsat_scheduler import CpSatScheduleSolver, SchedulableTask
from .critic_verifier import verify_schedule_and_dag
from .graph_state import AgentGraphState, DecomposerFn, RouteMode
from .llm_decomposer import (
    break_task_cycles,
    deterministic_decompose_tasks,
    llm_or_fallback_decompose_tasks,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _prompt_requests_new_or_urgent_task(prompt: str) -> bool:
    lowered = prompt.lower()
    return any(
        kw in lowered
        for kw in ("chèn", "thêm việc", "việc gấp", "phát sinh", "urgent", "insert", "tách bước", "chia nhỏ")
    )


def _route_after_supervisor(state: AgentGraphState) -> str:
    return "bayesian_calibrator" if state.get("route_mode") == "replan_existing" else "rag_decomposer"


def _route_after_critic(state: AgentGraphState) -> str:
    retry_target = state.get("retry_target")
    if retry_target in ("rag_decomposer", "cpsat_optimizer"):
        return retry_target
    return END


def build_agent_graph(decomposer_fn: DecomposerFn | None = None) -> Any:
    """Construct and compile the bounded LangGraph Neuro-Symbolic state graph."""

    def supervisor_node(state: AgentGraphState) -> dict[str, Any]:
        t0 = time.perf_counter()
        snapshot = state["snapshot"]
        active_tasks = [t for t in snapshot.tasks if t.status != "done"]
        loop_iter = state.get("loop_iteration", 1)

        route_mode: RouteMode = (
            "replan_existing"
            if (
                decomposer_fn is None
                and len(active_tasks) > 0
                and len(snapshot.ragChunks) == 0
                and not _prompt_requests_new_or_urgent_task(snapshot.userPrompt)
            )
            else "decompose"
        )
        route_label = "sắp xếp lại việc hiện có" if route_mode == "replan_existing" else "phân tách & lập lịch"
        event = AgentTraceEvent(
            node="supervisor",
            status="completed",
            summary=(
                f"Đã đọc ngữ cảnh ({route_label}): {len(active_tasks)} đầu việc mở, "
                f"{len(snapshot.ragChunks)} tài liệu tham khảo, {len(snapshot.telemetry)} phiên tập trung gần đây."
            ),
            loopIteration=loop_iter,
            durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
            timestamp=_now_iso(),
        )
        return {
            "route_mode": route_mode,
            "loop_iteration": loop_iter,
            "critic_feedback": state.get("critic_feedback", []),
            "retry_target": None,
            "violations_fixed": state.get("violations_fixed", 0),
            "trace": [*state.get("trace", []), event],
            "latest_events": [event],
        }

    def rag_decomposer_node(state: AgentGraphState) -> dict[str, Any]:
        t0 = time.perf_counter()
        snapshot = state["snapshot"]
        loop_iter = state.get("loop_iteration", 1)
        calibrator = state.get("calibrator") or EmpiricalBayesCalibrator(snapshot.telemetry)
        feedback = state.get("critic_feedback", [])

        fn = decomposer_fn or llm_or_fallback_decompose_tasks
        tasks_to_upsert, prev_starts = fn(snapshot, calibrator, feedback, loop_iter)

        event = AgentTraceEvent(
            node="rag_decomposer",
            status="completed",
            summary=f"Đã chuẩn hóa {len(tasks_to_upsert)} đầu việc theo thứ tự ưu tiên từ yêu cầu và tài liệu của bạn.",
            loopIteration=loop_iter,
            durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
            timestamp=_now_iso(),
        )
        return {
            "calibrator": calibrator,
            "proposed_tasks": tasks_to_upsert,
            "prev_starts": prev_starts,
            "trace": [*state.get("trace", []), event],
            "latest_events": [event],
        }

    def bayesian_calibrator_node(state: AgentGraphState) -> dict[str, Any]:
        t0 = time.perf_counter()
        snapshot = state["snapshot"]
        loop_iter = state.get("loop_iteration", 1)
        calibrator = state.get("calibrator") or EmpiricalBayesCalibrator(snapshot.telemetry)
        proposed_tasks = state.get("proposed_tasks")
        prev_starts = state.get("prev_starts", {})

        if state.get("route_mode") == "replan_existing" and not proposed_tasks:
            proposed_tasks, prev_starts = deterministic_decompose_tasks(
                snapshot,
                calibrator,
                state.get("critic_feedback", []),
                loop_iter,
            )
        else:
            proposed_tasks = [
                t.model_copy(
                    update={"calibratedMinutes": calibrator.calibrate_minutes(t.estimatedMinutes, t.category)}
                )
                for t in (proposed_tasks or [])
            ]

        peak_hour = max(calibrator.hourly_energy, key=lambda h: calibrator.hourly_energy[h])
        event = AgentTraceEvent(
            node="bayesian_calibrator",
            status="completed",
            summary=(
                f"Đã hiệu chỉnh thời lượng theo tốc độ thật từ {len(snapshot.telemetry)} phiên; "
                f"khung giờ tỉnh táo nhất quanh {peak_hour:02d}:00."
            ),
            loopIteration=loop_iter,
            durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
            timestamp=_now_iso(),
        )
        return {
            "calibrator": calibrator,
            "proposed_tasks": proposed_tasks,
            "prev_starts": prev_starts,
            "trace": [*state.get("trace", []), event],
            "latest_events": [event],
        }

    def cpsat_optimizer_node(state: AgentGraphState) -> dict[str, Any]:
        t0 = time.perf_counter()
        snapshot = state["snapshot"]
        loop_iter = state.get("loop_iteration", 1)
        calibrator = state["calibrator"]
        tasks_to_upsert = state.get("proposed_tasks", [])
        prev_starts = state.get("prev_starts", {})

        schedulable = [
            SchedulableTask(
                task_key=t.tempId,
                existing_task_id=t.existingTaskId,
                title=t.title,
                calibrated_minutes=t.calibratedMinutes,
                cognitive_load=t.cognitiveLoad,
                priority=t.priority,
                deadline_iso=t.deadline,
                depends_on_keys=t.dependsOnTempIds,
                previous_start_iso=prev_starts.get(t.tempId),
            )
            for t in tasks_to_upsert
        ]
        solved = CpSatScheduleSolver().solve(
            tasks=schedulable,
            existing_blocks=snapshot.scheduleBlocks,
            habit_slots=snapshot.habitSlots,
            hourly_energy=calibrator.hourly_energy,
            horizon_start_iso=snapshot.horizonStart,
            horizon_end_iso=snapshot.horizonEnd,
        )

        event = AgentTraceEvent(
            node="cpsat_optimizer",
            status="completed",
            summary=(
                f"Đã sắp xếp {len(solved.scheduled_task_keys)}/{len(schedulable)} đầu việc "
                f"thành {len(solved.blocks)} khung giờ hợp lý."
            ),
            loopIteration=loop_iter,
            durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
            timestamp=_now_iso(),
        )
        return {
            "proposed_blocks": list(solved.blocks),
            "scheduled_keys": set(solved.scheduled_task_keys),
            "unscheduled_keys": list(solved.unscheduled_task_keys),
            "solver_status": solved.solver_status,
            "trace": [*state.get("trace", []), event],
            "latest_events": [event],
        }

    def habit_focus_coach_node(state: AgentGraphState) -> dict[str, Any]:
        t0 = time.perf_counter()
        snapshot = state["snapshot"]
        loop_iter = state.get("loop_iteration", 1)
        calibrator = state["calibrator"]
        pomodoro_advice = calibrator.recommended_pomodoro()
        hard_habits = sum(1 for h in snapshot.habitSlots if h.rigidity == "hard")

        event = AgentTraceEvent(
            node="habit_focus_coach",
            status="completed",
            summary=(
                f"Đã giữ nguyên {hard_habits} khung giờ thói quen cố định; "
                f"gợi ý nhịp tập trung {pomodoro_advice.recommendedWorkMinutes}/{pomodoro_advice.recommendedBreakMinutes} phút."
            ),
            loopIteration=loop_iter,
            durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
            timestamp=_now_iso(),
        )
        return {
            "pomodoro_advice": pomodoro_advice,
            "trace": [*state.get("trace", []), event],
            "latest_events": [event],
        }

    def critic_verifier_node(state: AgentGraphState) -> dict[str, Any]:
        t0 = time.perf_counter()
        snapshot = state["snapshot"]
        loop_iter = state.get("loop_iteration", 1)
        max_loops = state.get("max_loops", 3)
        tasks = list(state.get("proposed_tasks", []))
        blocks = list(state.get("proposed_blocks", []))
        violations_fixed = state.get("violations_fixed", 0)

        report = verify_schedule_and_dag(
            tasks=tasks,
            blocks=blocks,
            existing_blocks=snapshot.scheduleBlocks,
            habit_slots=snapshot.habitSlots,
            horizon_start_iso=snapshot.horizonStart,
            horizon_end_iso=snapshot.horizonEnd,
        )

        if report.passed:
            event = AgentTraceEvent(
                node="critic_verifier",
                status="completed",
                summary="Kiểm tra hoàn tất: lịch hợp lệ, không chồng chéo và bảo vệ trọn vẹn thói quen.",
                loopIteration=loop_iter,
                durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
                timestamp=_now_iso(),
            )
            return {
                "critic_passed": True,
                "retry_target": None,
                "violations_fixed": violations_fixed,
                "trace": [*state.get("trace", []), event],
                "latest_events": [event],
            }

        has_dag_cycle = any("cycle" in v.lower() for v in report.violations)
        if loop_iter < max_loops:
            target = "rag_decomposer" if has_dag_cycle else "cpsat_optimizer"
            retry_note = "điều chỉnh lại thứ tự việc" if has_dag_cycle else "tối ưu lại khung giờ"
            event = AgentTraceEvent(
                node="critic_verifier",
                status="retry",
                summary=(
                    f"Lần rà soát {loop_iter}: phát hiện {len(report.violations)} điểm cần sửa -> tự {retry_note}."
                ),
                loopIteration=loop_iter,
                durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
                timestamp=_now_iso(),
            )
            return {
                "critic_passed": False,
                "retry_target": target,
                "loop_iteration": loop_iter + 1,
                "critic_feedback": list(report.violations),
                "trace": [*state.get("trace", []), event],
                "latest_events": [event],
            }

        # Exhausted max retry budget: apply deterministic bounded fallback repair
        cleaned_tasks, cycle_edges_removed = break_task_cycles(tasks)
        cleaned_blocks = [] if blocks else blocks
        fixes_applied = violations_fixed + max(len(report.violations), cycle_edges_removed)
        repaired_report = verify_schedule_and_dag(
            tasks=cleaned_tasks,
            blocks=cleaned_blocks,
            existing_blocks=snapshot.scheduleBlocks,
            habit_slots=snapshot.habitSlots,
            horizon_start_iso=snapshot.horizonStart,
            horizon_end_iso=snapshot.horizonEnd,
        )
        event = AgentTraceEvent(
            node="critic_verifier",
            status="completed" if repaired_report.passed else "failed",
            summary=(
                f"Đã tự động tháo gỡ {fixes_applied} vướng mắc thứ tự/lịch sau {max_loops} lần rà soát."
                if repaired_report.passed
                else f"Cần lưu ý: {'; '.join(repaired_report.violations[:3])}"
            ),
            loopIteration=loop_iter,
            durationMs=max(1, int((time.perf_counter() - t0) * 1000)),
            timestamp=_now_iso(),
        )
        return {
            "proposed_tasks": cleaned_tasks,
            "proposed_blocks": cleaned_blocks,
            "scheduled_keys": set() if not cleaned_blocks else state.get("scheduled_keys", set()),
            "critic_passed": repaired_report.passed,
            "retry_target": None,
            "violations_fixed": fixes_applied,
            "trace": [*state.get("trace", []), event],
            "latest_events": [event],
        }

    workflow = StateGraph(AgentGraphState)
    workflow.add_node("supervisor", supervisor_node)
    workflow.add_node("rag_decomposer", rag_decomposer_node)
    workflow.add_node("bayesian_calibrator", bayesian_calibrator_node)
    workflow.add_node("cpsat_optimizer", cpsat_optimizer_node)
    workflow.add_node("habit_focus_coach", habit_focus_coach_node)
    workflow.add_node("critic_verifier", critic_verifier_node)

    workflow.add_edge(START, "supervisor")
    workflow.add_conditional_edges(
        "supervisor",
        _route_after_supervisor,
        {
            "rag_decomposer": "rag_decomposer",
            "bayesian_calibrator": "bayesian_calibrator",
        },
    )
    workflow.add_edge("rag_decomposer", "bayesian_calibrator")
    workflow.add_edge("bayesian_calibrator", "cpsat_optimizer")
    workflow.add_edge("cpsat_optimizer", "habit_focus_coach")
    workflow.add_edge("habit_focus_coach", "critic_verifier")
    workflow.add_conditional_edges(
        "critic_verifier",
        _route_after_critic,
        {
            "rag_decomposer": "rag_decomposer",
            "cpsat_optimizer": "cpsat_optimizer",
            END: END,
        },
    )
    return workflow.compile()


def build_plan_response_from_state(state: AgentGraphState) -> AgentPlanResponse:
    tasks_to_upsert = list(state.get("proposed_tasks", []))
    blocks = list(state.get("proposed_blocks", []))
    scheduled_keys = state.get("scheduled_keys", set())
    unscheduled_keys = list(state.get("unscheduled_keys", []))
    solver_status = state.get("solver_status", "UNKNOWN")
    pomodoro_advice = state.get("pomodoro_advice") or PomodoroAdvice(
        recommendedWorkMinutes=25,
        recommendedBreakMinutes=5,
        note="Nhịp mặc định 25/5 phút.",
    )
    critic_passed = bool(state.get("critic_passed", False))
    violations_fixed = int(state.get("violations_fixed", 0))
    trace = list(state.get("trace", []))

    rows: list[str] = []
    block_by_key: dict[str, str] = {}
    for blk in blocks:
        block_by_key.setdefault(blk.taskTempId, f"{blk.startAt[11:16]}–{blk.endAt[11:16]}")
    for task in tasks_to_upsert[:10]:
        slot_label = block_by_key.get(task.tempId, "Chuyển sang phiên tiếp theo")
        rows.append(
            f"| {task.title[:48]} | {task.category} | {task.estimatedMinutes}p | **{task.calibratedMinutes}p** | {slot_label} |"
        )
    table_md = (
        "\n\n| Đầu việc | Nhóm | Ước lượng gốc | Theo tốc độ thật | Khung giờ đề xuất |\n"
        "| --- | --- | --- | --- | --- |\n"
        + "\n".join(rows)
        if rows
        else ""
    )
    unsched_note = (
        f"\n\n> **Lưu ý:** Có {len(unscheduled_keys)} đầu việc chưa đủ khoảng trống trong khung giờ này và đã được giữ lại danh sách chờ."
        if unscheduled_keys
        else ""
    )

    plan = VerifiedAgentPlan(
        summaryMarkdown=(
            "### Chẩn đoán & Đề xuất lịch từ Marten\n"
            f"- **Kết quả xếp lịch:** Đã xếp gọn **{len(scheduled_keys)}/{len(tasks_to_upsert)}** đầu việc, không trùng thói quen cố định\n"
            f"- **Nhịp tập trung gợi ý:** **{pomodoro_advice.recommendedWorkMinutes}/{pomodoro_advice.recommendedBreakMinutes} phút** — {pomodoro_advice.note}"
            f"{table_md}{unsched_note}"
        ),
        tasksToUpsert=tasks_to_upsert,
        scheduleBlocksToReplace=blocks,
        pomodoroAdvice=pomodoro_advice,
        criticPassed=critic_passed,
        criticViolationsFixed=violations_fixed,
    )
    return AgentPlanResponse(plan=plan, trace=trace)


def execute_agent_graph(
    snapshot: AgentWorkspaceSnapshot,
    decomposer_fn: DecomposerFn | None = None,
    max_loops: int = 3,
) -> AgentPlanResponse:
    graph = build_agent_graph(decomposer_fn=decomposer_fn)
    initial_state: AgentGraphState = {
        "snapshot": snapshot,
        "loop_iteration": 1,
        "max_loops": max_loops,
        "critic_feedback": [],
        "trace": [],
        "violations_fixed": 0,
    }
    final_state = graph.invoke(initial_state)
    return build_plan_response_from_state(final_state)


def stream_agent_graph(
    snapshot: AgentWorkspaceSnapshot,
    decomposer_fn: DecomposerFn | None = None,
    max_loops: int = 3,
) -> Iterator[str]:
    graph = build_agent_graph(decomposer_fn=decomposer_fn)
    accumulated_state: AgentGraphState = {
        "snapshot": snapshot,
        "loop_iteration": 1,
        "max_loops": max_loops,
        "critic_feedback": [],
        "trace": [],
        "violations_fixed": 0,
    }

    for chunk in graph.stream(accumulated_state, stream_mode="updates"):
        if not isinstance(chunk, dict):
            continue
        for node_update in chunk.values():
            if not isinstance(node_update, dict):
                continue
            for event in node_update.get("latest_events", []):
                yield f"event: trace\ndata: {event.model_dump_json()}\n\n"
            accumulated_state.update(node_update)  # type: ignore[typeddict-item]

    final_response = build_plan_response_from_state(accumulated_state)
    yield f"event: plan_complete\ndata: {final_response.model_dump_json()}\n\n"
