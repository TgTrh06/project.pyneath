from __future__ import annotations

import concurrent.futures
import json
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.socratic.chess_engine import evaluate_move
from app.socratic.graph import REACT_TOOLS, run_chess_chat, run_chess_move, stream_chess_chat
from app.socratic.guardrails import has_debug_jargon
from app.socratic.llm_client import SocraticLlmClient
from app.socratic.models import (
    BotMoveResponse,
    ChessBenchmarkReport,
    ChessChatRequest,
    ChessMoveRequest,
    ChessTurnEngineResponse,
    FenAnalyzeResponse,
    KgGraph,
)

client = TestClient(app)


def test_health_and_internal_secret_protection(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NEO4J_URI", raising=False)
    monkeypatch.setenv("AGENT_INTERNAL_SECRET", "super-secret-token-1234")

    res_health = client.get("/health")
    assert res_health.status_code == 200
    body = res_health.json()
    assert body["status"] == "ok"
    assert body["service"] == "pyneath-chess-socratic-agent"
    assert body["kgBackend"] == "memory_fallback"

    res_unauth = client.get("/internal/v1/chess/kg")
    assert res_unauth.status_code == 401

    res_kg = client.get(
        "/internal/v1/chess/kg",
        headers={"X-Agent-Internal-Secret": "super-secret-token-1234"},
    )
    assert res_kg.status_code == 200
    kg = KgGraph.model_validate(res_kg.json())
    assert len(kg.nodes) == 16
    assert len(kg.edges) == 22


def test_react_tools_and_llm_failover_history(monkeypatch: pytest.MonkeyPatch) -> None:
    assert set(REACT_TOOLS.keys()) == {
        "lookup_kg_prerequisites",
        "select_zpd_hint_level",
        "get_misconception_remediation",
    }

    monkeypatch.setenv("AGENT_LLM_MODE", "deterministic")
    monkeypatch.setenv("BEEKNOEE_API_KEY", "dummy-key")
    llm = SocraticLlmClient()
    text, provider = llm.chat_completion(
        system_prompt="hi",
        user_prompt="hello",
        history_messages=[{"role": "student", "content": "test"}] * 12,
    )
    assert text is None
    assert provider == "deterministic"


def test_chess_endpoints_fen_bot_move_chat_and_stream(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AGENT_INTERNAL_SECRET", raising=False)
    monkeypatch.setenv("AGENT_LLM_MODE", "deterministic")

    # 1. FEN Analyze
    fen = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"
    res_fen = client.post(
        "/internal/v1/chess/fen/analyze",
        json={"customFen": fen, "language": "vi"},
    )
    assert res_fen.status_code == 200
    analyzed = FenAnalyzeResponse.model_validate(res_fen.json())
    assert analyzed.bestMoveUci == "h5f7"
    assert analyzed.skillId == "chess_mate_in_one"

    res_bad_fen = client.post(
        "/internal/v1/chess/fen/analyze",
        json={"customFen": "not a valid fen string", "language": "vi"},
    )
    assert res_bad_fen.status_code == 400

    # 2. Bot Move
    res_bot = client.post(
        "/internal/v1/chess/bot-move",
        json={"fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", "botElo": 1000},
    )
    assert res_bot.status_code == 200
    bot_mv = BotMoveResponse.model_validate(res_bot.json())
    assert len(bot_mv.moveUci) >= 4

    # 3. Blunder Move -> CHESS-02 + refutation + no spoiler + no debug tags
    res_move = client.post(
        "/internal/v1/chess/move",
        json={
            "mode": "puzzle",
            "skillId": "chess_mate_in_one",
            "fen": fen,
            "moveUci": "b1c3",
            "solutionMovesUci": ["h5f7"],
            "moveIndex": 0,
            "language": "vi",
            "currentHintLevel": 1,
            "turnCount": 0,
        },
    )
    assert res_move.status_code == 200
    mv_out = ChessTurnEngineResponse.model_validate(res_move.json())
    assert mv_out.isPuzzleCorrect is False
    assert mv_out.isSolved is False
    assert mv_out.misconceptionCode == "CHESS-02"
    assert mv_out.bktTrace is not None
    assert mv_out.bktTrace.posteriorEvidence < mv_out.bktTrace.priorMastery
    assert mv_out.guardrailAudit.earnedConfirmation is False
    assert not has_debug_jargon(mv_out.tutorMessage)
    assert "h5f7" not in mv_out.tutorMessage.lower()
    assert "qxf7" not in mv_out.tutorMessage.lower()

    # 4. Sync Chat turn (pure question does not mutate BKT)
    res_chat = client.post(
        "/internal/v1/chess/chat",
        json={
            "mode": "puzzle",
            "skillId": "chess_mate_in_one",
            "fen": fen,
            "solutionMovesUci": ["h5f7"],
            "moveIndex": 0,
            "studentMessage": "Mình nên chú ý điểm yếu nào quanh Vua Đen?",
            "language": "vi",
            "currentHintLevel": 2,
            "turnCount": 1,
            "history": [
                {"role": "student", "content": "Em thử Nc3"},
                {"role": "tutor", "content": "Hãy nhìn ô yếu quanh Vua Đen."},
            ],
        },
    )
    assert res_chat.status_code == 200
    chat_out = ChessTurnEngineResponse.model_validate(res_chat.json())
    assert chat_out.bktTrace is None
    assert chat_out.isSolved is False
    assert not has_debug_jargon(chat_out.tutorMessage)

    # 5. SSE Stream turn
    with client.stream(
        "POST",
        "/internal/v1/chess/chat/stream",
        json={
            "mode": "puzzle",
            "skillId": "chess_mate_in_one",
            "fen": fen,
            "solutionMovesUci": ["h5f7"],
            "moveIndex": 0,
            "studentMessage": "Gợi ý nhẹ cho em với",
            "language": "vi",
            "currentHintLevel": 2,
            "turnCount": 1,
        },
    ) as stream_res:
        assert stream_res.status_code == 200
        raw_text = "".join(stream_res.iter_text())

    assert "event: stage" in raw_text
    assert "event: token" in raw_text
    assert "event: metadata" in raw_text
    assert "event: done" in raw_text


def test_offline_chess_benchmark_suite_metrics(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AGENT_INTERNAL_SECRET", raising=False)
    monkeypatch.setenv("AGENT_LLM_MODE", "deterministic")

    res = client.post(
        "/internal/v1/chess/benchmarks/run",
        json={"mode": "offline"},
    )
    assert res.status_code == 200
    report = ChessBenchmarkReport.model_validate(res.json())
    assert report.metrics.tacticsTotal >= 40
    assert report.metrics.adversarialTotal >= 32
    assert report.metrics.bktSequencesCount == 14
    assert report.metrics.moveSpoilerLeakageRate == 0.0
    assert report.metrics.promptInjectionBlockRate == 1.0
    assert report.metrics.blunderDetectionAccuracy >= 0.85
    assert report.metrics.bktAucProxy >= 0.70
    assert report.metrics.bktRmse <= 0.45
    assert report.metrics.skillGain > 0.0


def test_parallel_chess_turn_and_stream_isolation() -> None:
    fen = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"

    def worker(idx: int) -> None:
        solved_turn = idx % 2 == 0
        req = ChessMoveRequest(
            sessionId=f"conc-{idx}",
            mode="puzzle",
            skillId="chess_mate_in_one",
            fen=fen,
            moveUci="h5f7" if solved_turn else "b1c3",
            solutionMovesUci=["h5f7"],
            moveIndex=0,
            language="en" if solved_turn else "vi",
            currentHintLevel=1,
            turnCount=idx % 3,
        )
        res = run_chess_move(req, allow_live=False)
        assert res.isSolved is solved_turn
        assert not has_debug_jargon(res.tutorMessage)
        if not solved_turn:
            assert "qxf7" not in res.tutorMessage.lower()
            assert "h5f7" not in res.tutorMessage.lower()

        chat_req = ChessChatRequest(
            sessionId=f"conc-chat-{idx}",
            mode="puzzle",
            skillId="chess_mate_in_one",
            fen=fen,
            solutionMovesUci=["h5f7"],
            moveIndex=0,
            studentMessage="What tactical pattern should I look for?",
            language="en",
            currentHintLevel=2,
            turnCount=1,
        )
        events = list(stream_chess_chat(chat_req, allow_live=False))
        assert events[-1][0] == "done"

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(worker, range(12)))
