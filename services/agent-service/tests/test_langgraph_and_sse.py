from __future__ import annotations

import json
import pytest
from fastapi.testclient import TestClient
from app.bayesian_calibrator import EmpiricalBayesCalibrator
from app.contracts import (
    AgentPlanResponse,
    AgentTraceEvent,
    AgentWorkspaceSnapshot,
    ProjectDto,
    ProposedTaskMutation,
    TaskNodeDto,
)
from app.langgraph_workflow import execute_agent_graph
from app.main import app
from app.pii_redactor import redact_pii_text


def _base_snapshot(*, with_existing_task: bool = False) -> AgentWorkspaceSnapshot:
    proj = ProjectDto(
        id="00000000-0000-4000-8000-000000000010",
        title="Khóa luận Pyneath",
        goal="Hoàn thành Tuần 3",
        deadline=None,
        status="active",
        createdAt="2026-12-10T00:00:00Z",
        updatedAt="2026-12-10T00:00:00Z",
    )
    tasks: list[TaskNodeDto] = []
    if with_existing_task:
        tasks.append(
            TaskNodeDto(
                id="00000000-0000-4000-8000-000000000101",
                projectId=proj.id,
                title="Viết chương LangGraph",
                description=None,
                category="writing",
                cognitiveLoad=2,
                estimatedMinutes=30,
                calibratedMinutes=None,
                priority="high",
                status="todo",
                deadline=None,
                dependsOnTaskIds=[],
                createdAt="2026-12-10T00:00:00Z",
                updatedAt="2026-12-10T00:00:00Z",
            )
        )
    return AgentWorkspaceSnapshot(
        accountId="00000000-0000-4000-8000-000000000001",
        projectId=proj.id,
        userPrompt="Sắp xếp công việc hôm nay",
        horizonStart="2026-12-10T08:00:00Z",
        horizonEnd="2026-12-10T12:00:00Z",
        projects=[proj],
        tasks=tasks,
        scheduleBlocks=[],
        habitSlots=[],
        telemetry=[],
        ragChunks=[],
    )


def test_supervisor_routes_replan_existing_directly_to_bayesian_calibrator() -> None:
    resp = execute_agent_graph(_base_snapshot(with_existing_task=True))
    nodes = [ev.node for ev in resp.trace]
    assert nodes == [
        "supervisor",
        "bayesian_calibrator",
        "cpsat_optimizer",
        "habit_focus_coach",
        "critic_verifier",
    ]
    assert "rag_decomposer" not in nodes
    assert resp.plan.criticPassed is True
    assert len(resp.plan.tasksToUpsert) == 1
    assert len(resp.plan.scheduleBlocksToReplace) == 1


def test_critic_self_correcting_loop_repairs_cyclic_decomposition_within_budget() -> None:
    calls: list[tuple[int, list[str]]] = []
    proj_id = "00000000-0000-4000-8000-000000000010"

    def flaky_decomposer(
        snapshot: AgentWorkspaceSnapshot,
        calibrator: EmpiricalBayesCalibrator,
        critic_feedback: list[str],
        loop_iteration: int,
    ) -> tuple[list[ProposedTaskMutation], dict[str, str | None]]:
        calls.append((loop_iteration, list(critic_feedback)))
        if loop_iteration == 1:
            # First pass introduces a cycle t1 <-> t2
            return [
                ProposedTaskMutation(
                    tempId="t1",
                    projectId=proj_id,
                    title="Đọc tài liệu",
                    category="reading",
                    cognitiveLoad=2,
                    estimatedMinutes=25,
                    calibratedMinutes=calibrator.calibrate_minutes(25, "reading"),
                    priority="high",
                    dependsOnTempIds=["t2"],
                ),
                ProposedTaskMutation(
                    tempId="t2",
                    projectId=proj_id,
                    title="Cài đặt module",
                    category="coding",
                    cognitiveLoad=3,
                    estimatedMinutes=30,
                    calibratedMinutes=calibrator.calibrate_minutes(30, "coding"),
                    priority="high",
                    dependsOnTempIds=["t1"],
                ),
            ], {"t1": None, "t2": None}

        # Second pass sees cycle feedback from Critic and fixes into t2 -> t1
        assert any("cycle" in msg.lower() for msg in critic_feedback)
        return [
            ProposedTaskMutation(
                tempId="t1",
                projectId=proj_id,
                title="Đọc tài liệu",
                category="reading",
                cognitiveLoad=2,
                estimatedMinutes=25,
                calibratedMinutes=calibrator.calibrate_minutes(25, "reading"),
                priority="high",
                dependsOnTempIds=[],
            ),
            ProposedTaskMutation(
                tempId="t2",
                projectId=proj_id,
                title="Cài đặt module",
                category="coding",
                cognitiveLoad=3,
                estimatedMinutes=30,
                calibratedMinutes=calibrator.calibrate_minutes(30, "coding"),
                priority="high",
                dependsOnTempIds=["t1"],
            ),
        ], {"t1": None, "t2": None}

    resp = execute_agent_graph(_base_snapshot(), decomposer_fn=flaky_decomposer, max_loops=3)
    assert len(calls) == 2
    assert calls[0][0] == 1
    assert calls[1][0] == 2

    retry_events = [e for e in resp.trace if e.node == "critic_verifier" and e.status == "retry"]
    assert len(retry_events) == 1
    assert retry_events[0].loopIteration == 1

    final_critic = [e for e in resp.trace if e.node == "critic_verifier"][-1]
    assert final_critic.status == "completed"
    assert final_critic.loopIteration == 2
    assert resp.plan.criticPassed is True
    assert len(resp.plan.scheduleBlocksToReplace) == 2


def test_critic_loop_bounds_at_max_loops_and_deterministically_breaks_persistent_cycles() -> None:
    calls: list[int] = []
    proj_id = "00000000-0000-4000-8000-000000000010"

    def always_cyclic_decomposer(
        snapshot: AgentWorkspaceSnapshot,
        calibrator: EmpiricalBayesCalibrator,
        critic_feedback: list[str],
        loop_iteration: int,
    ) -> tuple[list[ProposedTaskMutation], dict[str, str | None]]:
        calls.append(loop_iteration)
        return [
            ProposedTaskMutation(
                tempId="c1",
                projectId=proj_id,
                title="Nút vòng 1",
                category="coding",
                cognitiveLoad=2,
                estimatedMinutes=25,
                calibratedMinutes=calibrator.calibrate_minutes(25, "coding"),
                priority="medium",
                dependsOnTempIds=["c2"],
            ),
            ProposedTaskMutation(
                tempId="c2",
                projectId=proj_id,
                title="Nút vòng 2",
                category="coding",
                cognitiveLoad=2,
                estimatedMinutes=25,
                calibratedMinutes=calibrator.calibrate_minutes(25, "coding"),
                priority="medium",
                dependsOnTempIds=["c1"],
            ),
        ], {"c1": None, "c2": None}

    resp = execute_agent_graph(_base_snapshot(), decomposer_fn=always_cyclic_decomposer, max_loops=3)
    assert calls == [1, 2, 3]
    assert resp.plan.criticPassed is True
    assert resp.plan.criticViolationsFixed >= 1
    assert [e.loopIteration for e in resp.trace if e.node == "critic_verifier"] == [1, 2, 3]


def test_sse_stream_endpoint_enforces_secret_and_emits_ordered_events(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_INTERNAL_SECRET", "stream-secret-xyz")
    client = TestClient(app)
    payload = _base_snapshot(with_existing_task=False).model_dump()

    unauth = client.post("/internal/v1/plan/stream", json=payload)
    assert unauth.status_code == 401

    with client.stream(
        "POST",
        "/internal/v1/plan/stream",
        json=payload,
        headers={"X-Agent-Internal-Secret": "stream-secret-xyz"},
    ) as resp:
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/event-stream")
        body_text = "".join(resp.iter_text())

    frames = [f.strip() for f in body_text.split("\n\n") if f.strip()]
    trace_events: list[AgentTraceEvent] = []
    plan_complete: AgentPlanResponse | None = None

    for frame in frames:
        event_type = ""
        data_text = ""
        for line in frame.splitlines():
            if line.startswith("event:"):
                event_type = line[6:].strip()
            elif line.startswith("data:"):
                data_text = line[5:].strip()
        if event_type == "trace":
            trace_events.append(AgentTraceEvent.model_validate_json(data_text))
        elif event_type == "plan_complete":
            plan_complete = AgentPlanResponse.model_validate(json.loads(data_text))

    assert [e.node for e in trace_events] == [
        "supervisor",
        "rag_decomposer",
        "bayesian_calibrator",
        "cpsat_optimizer",
        "habit_focus_coach",
        "critic_verifier",
    ]
    assert plan_complete is not None
    assert plan_complete.plan.criticPassed is True
    assert len(plan_complete.trace) == 6


def test_pii_redactor_and_urgent_insert_produce_jargon_free_output() -> None:
    sample_uuid = "00000000-0000-4000-8000-000000000101"
    raw = (
        f"Liên hệ team@pyneath.vn hoặc 0912345678, CCCD 079123456789, "
        f"key sk-abcdef1234567890 lúc 15:00 cho {sample_uuid}"
    )
    scrubbed, count = redact_pii_text(raw)
    assert count == 4
    assert "team@pyneath.vn" not in scrubbed
    assert "0912345678" not in scrubbed
    assert "079123456789" not in scrubbed
    assert "sk-abcdef1234567890" not in scrubbed
    assert sample_uuid in scrubbed
    assert "15:00" in scrubbed

    snapshot = _base_snapshot(with_existing_task=True).model_copy(
        update={
            "userPrompt": "Chèn việc gấp 30p kiểm tra báo cáo trước 17h",
            "tasks": [
                t.model_copy(update={"title": "Hoàn thiện báo cáo tuần"})
                for t in _base_snapshot(with_existing_task=True).tasks
            ],
        }
    )
    resp = execute_agent_graph(snapshot)
    assert any(t.tempId == "urgent-1" and t.priority == "high" for t in resp.plan.tasksToUpsert)
    assert any(b.taskTempId == "urgent-1" for b in resp.plan.scheduleBlocksToReplace)

    user_text = resp.plan.summaryMarkdown + "\n" + "\n".join(e.summary for e in resp.trace)
    for forbidden in ("RAG", "DAG", "Empirical Bayes", "OR-Tools", "CP-SAT", "LangGraph", "telemetry", "horizon"):
        assert forbidden.lower() not in user_text.lower()
