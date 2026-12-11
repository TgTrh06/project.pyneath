from __future__ import annotations

import httpx
import pytest
from app.bayesian_calibrator import EmpiricalBayesCalibrator
from app.contracts import AgentWorkspaceSnapshot
from app.llm_decomposer import llm_or_fallback_decompose_tasks


def _snapshot() -> AgentWorkspaceSnapshot:
    return AgentWorkspaceSnapshot.model_validate(
        {
            "accountId": "00000000-0000-4000-8000-000000000001",
            "projectId": "00000000-0000-4000-8000-000000000010",
            "userPrompt": "Chia nhỏ module Docker deploy",
            "horizonStart": "2026-12-10T08:00:00Z",
            "horizonEnd": "2026-12-10T12:00:00Z",
            "projects": [
                {
                    "id": "00000000-0000-4000-8000-000000000010",
                    "title": "Pyneath Deploy",
                    "goal": "Dockerize",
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
    )


def test_beeknoee_priority_and_fenced_json_parsing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("BEEKNOEE_API_KEY", "bee-secret-test")
    monkeypatch.setenv("BEEKNOEE_BASE_URL", "https://platform.beeknoee.com/v1/")
    monkeypatch.setenv("BEEKNOEE_MODEL", "bee-tok/claude-haiku-5-5")
    monkeypatch.delenv("AGENT_LLM_MODEL", raising=False)
    monkeypatch.setenv("OPENROUTER_API_KEY", "or-ignored")

    captured: dict[str, object] = {}

    class _FakeResponse:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict:
            return {
                "choices": [
                    {
                        "message": {
                            "content": (
                                "```json\n"
                                '{"tasks":[{"tempId":"t-1","existingTaskId":null,"title":"Viết Dockerfile API",'
                                '"category":"coding","cognitiveLoad":2,"estimatedMinutes":30,"priority":"high","dependsOnTempIds":[]}]}\n'
                                "```"
                            )
                        }
                    }
                ]
            }

    def fake_post(self, url: str, headers: dict, json: dict) -> _FakeResponse:
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json
        return _FakeResponse()

    monkeypatch.setattr(httpx.Client, "post", fake_post)

    calibrator = EmpiricalBayesCalibrator([])
    tasks, _ = llm_or_fallback_decompose_tasks(_snapshot(), calibrator)

    assert captured["url"] == "https://platform.beeknoee.com/v1/chat/completions"
    assert captured["headers"] == {
        "Authorization": "Bearer bee-secret-test",
        "Content-Type": "application/json",
    }
    assert captured["json"]["model"] == "bee-tok/claude-haiku-5-5"
    assert len(tasks) == 1
    assert tasks[0].title == "Viết Dockerfile API"
    assert tasks[0].category == "coding"


def test_beeknoee_error_falls_back_to_deterministic_decomposer(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("BEEKNOEE_API_KEY", "bee-secret-test")

    def fake_post_error(self, url: str, headers: dict, json: dict):
        raise httpx.ConnectError("upstream down")

    monkeypatch.setattr(httpx.Client, "post", fake_post_error)

    calibrator = EmpiricalBayesCalibrator([])
    tasks, _ = llm_or_fallback_decompose_tasks(_snapshot(), calibrator)

    assert len(tasks) == 1
    assert tasks[0].tempId == "task-1"
    assert "Chia nhỏ module Docker deploy" in tasks[0].title
