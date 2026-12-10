import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.contracts import PomodoroAdvice, ProposedTaskMutation, VerifiedAgentPlan
from app.main import app

client = TestClient(app)


def _sample_snapshot() -> dict:
    return {
        "accountId": "00000000-0000-4000-8000-000000000001",
        "projectId": "00000000-0000-4000-8000-000000000010",
        "userPrompt": "Chia nhỏ đề cương khóa luận và xếp 1 khối Pomodoro",
        "horizonStart": "2026-12-10T08:00:00Z",
        "horizonEnd": "2026-12-10T12:00:00Z",
        "projects": [
            {
                "id": "00000000-0000-4000-8000-000000000010",
                "title": "Khóa luận Pyneath",
                "goal": "Hoàn thành Tuần 1",
                "deadline": None,
                "status": "active",
                "createdAt": "2026-12-10T00:00:00Z",
                "updatedAt": "2026-12-10T00:00:00Z",
            }
        ],
        "tasks": [],
        "scheduleBlocks": [],
        "habitSlots": [],
        "telemetry": [],
        "ragChunks": [],
    }


def test_health_contract() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "pyneath-agent-service"
    assert payload["contractVersion"] == "1.0.0"


def test_shared_secret_enforced_when_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_INTERNAL_SECRET", "super-secret-token-1234")
    unauthorized = client.post("/internal/v1/plan", json=_sample_snapshot())
    assert unauthorized.status_code == 401

    wrong = client.post(
        "/internal/v1/plan",
        json=_sample_snapshot(),
        headers={"X-Agent-Internal-Secret": "wrong"},
    )
    assert wrong.status_code == 401

    authorized = client.post(
        "/internal/v1/plan",
        json=_sample_snapshot(),
        headers={"X-Agent-Internal-Secret": "super-secret-token-1234"},
    )
    assert authorized.status_code == 200


def test_plan_endpoint_rejects_extra_fields_and_returns_6_node_trace(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AGENT_INTERNAL_SECRET", raising=False)
    bad_payload = {**_sample_snapshot(), "unexpectedField": True}
    assert client.post("/internal/v1/plan", json=bad_payload).status_code == 422

    response = client.post("/internal/v1/plan", json=_sample_snapshot())
    assert response.status_code == 200
    data = response.json()
    assert len(data["trace"]) == 6
    assert [step["node"] for step in data["trace"]] == [
        "supervisor",
        "rag_decomposer",
        "bayesian_calibrator",
        "cpsat_optimizer",
        "habit_focus_coach",
        "critic_verifier",
    ]
    assert data["plan"]["criticPassed"] is True
    assert len(data["plan"]["tasksToUpsert"]) == 1
    assert len(data["plan"]["scheduleBlocksToReplace"]) == 1


def test_verified_agent_plan_rejects_cyclic_task_dependencies() -> None:
    with pytest.raises(ValidationError, match="Cyclic dependency"):
        VerifiedAgentPlan(
            summaryMarkdown="Invalid cyclic plan",
            tasksToUpsert=[
                ProposedTaskMutation(
                    tempId="t1",
                    projectId="00000000-0000-4000-8000-000000000010",
                    title="Task 1",
                    category="coding",
                    cognitiveLoad=2,
                    estimatedMinutes=25,
                    calibratedMinutes=25,
                    priority="medium",
                    dependsOnTempIds=["t2"],
                ),
                ProposedTaskMutation(
                    tempId="t2",
                    projectId="00000000-0000-4000-8000-000000000010",
                    title="Task 2",
                    category="coding",
                    cognitiveLoad=2,
                    estimatedMinutes=25,
                    calibratedMinutes=25,
                    priority="medium",
                    dependsOnTempIds=["t1"],
                ),
            ],
            scheduleBlocksToReplace=[],
            pomodoroAdvice=PomodoroAdvice(recommendedWorkMinutes=25, recommendedBreakMinutes=5, note="Ok"),
            criticPassed=False,
            criticViolationsFixed=0,
        )
