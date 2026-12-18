from __future__ import annotations

import json
from typing import Iterator

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.responses import StreamingResponse

from .security import verify_internal_secret
from .socratic.benchmarks import run_benchmark_suite
from .socratic.chess_engine import analyze_fen_position, choose_bot_move
from .socratic.graph import run_chess_chat, run_chess_move, stream_chess_chat
from .socratic.knowledge_graph import build_knowledge_graph, get_kg_backend_status
from .socratic.models import (
    BenchmarkRunRequest,
    BotMoveRequest,
    BotMoveResponse,
    ChessBenchmarkReport,
    ChessChatRequest,
    ChessMoveRequest,
    ChessTurnEngineResponse,
    FenAnalyzeRequest,
    FenAnalyzeResponse,
    KgGraph,
)

app = FastAPI(
    title="VIN-02 Pyneath Chess Socratic Coach Compute Engine",
    version="4.0.0",
)


@app.get("/health")
def health() -> dict:
    kg_backend = get_kg_backend_status()
    return {
        "status": "ok",
        "service": "pyneath-chess-socratic-agent",
        "contractVersion": "4.0.0",
        "kgBackend": kg_backend,
        "capabilities": [
            "python_chess_alphabeta_quiescence_pst",
            "deterministic_corbett_anderson_bkt",
            "hint_discounted_transition",
            "zpd_16_skill_knowledge_graph",
            "neo4j_cypher_with_memory_fallback",
            "chess_16_tactical_misconception_detector",
            "dual_layer_chess_move_spoiler_guardrail",
            "langgraph_3_agent_chess_coach",
            "safe_stage_sse_streaming",
            "custom_fen_ingestion",
            "automated_chess_benchmark_lab",
        ],
    }


@app.get(
    "/internal/v1/chess/kg",
    response_model=KgGraph,
    dependencies=[Depends(verify_internal_secret)],
)
def get_chess_kg() -> KgGraph:
    return build_knowledge_graph()


@app.post(
    "/internal/v1/chess/fen/analyze",
    response_model=FenAnalyzeResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_analyze_fen(req: FenAnalyzeRequest) -> FenAnalyzeResponse:
    try:
        res = analyze_fen_position(req.customFen, language=req.language)
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_FEN", "message": str(err)},
        ) from err

    return FenAnalyzeResponse(
        fen=res.fen,
        sideToMove=res.side_to_move,
        evalCp=res.eval_cp,
        bestMoveUci=res.best_move_uci,
        bestMoveSan=res.best_move_san,
        skillId=res.skill_id,
        difficulty=res.difficulty,
        titleVi=res.title_vi,
        titleEn=res.title_en,
        promptVi=res.prompt_vi,
        promptEn=res.prompt_en,
        tacticalMotifNotes=res.tactical_motif_notes,
        boardAnnotations=res.board_annotations,
    )


@app.post(
    "/internal/v1/chess/bot-move",
    response_model=BotMoveResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_bot_move(req: BotMoveRequest) -> BotMoveResponse:
    try:
        res = choose_bot_move(req.fen, bot_elo=req.botElo, seed_key=req.seedKey)
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_FEN", "message": str(err)},
        ) from err

    return BotMoveResponse(
        moveUci=res.move_uci,
        moveSan=res.move_san,
        fenAfter=res.fen_after,
        evalCp=res.eval_cp,
        isCheckmate=res.is_checkmate,
        isStalemate=res.is_stalemate,
        isGameOver=res.is_game_over,
    )


@app.post(
    "/internal/v1/chess/move",
    response_model=ChessTurnEngineResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_chess_move(req: ChessMoveRequest) -> ChessTurnEngineResponse:
    try:
        return run_chess_move(req, allow_live=True)
    except KeyError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "UNKNOWN_SKILL", "message": str(err)},
        ) from err
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_CHESS_MOVE", "message": str(err)},
        ) from err


@app.post(
    "/internal/v1/chess/chat",
    response_model=ChessTurnEngineResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_chess_chat(req: ChessChatRequest) -> ChessTurnEngineResponse:
    try:
        return run_chess_chat(req, allow_live=True)
    except KeyError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "UNKNOWN_SKILL", "message": str(err)},
        ) from err
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_FEN", "message": str(err)},
        ) from err


@app.post(
    "/internal/v1/chess/chat/stream",
    dependencies=[Depends(verify_internal_secret)],
)
def post_chess_chat_stream(req: ChessChatRequest) -> StreamingResponse:
    def event_generator() -> Iterator[str]:
        try:
            for event_name, payload in stream_chess_chat(req, allow_live=True):
                encoded = json.dumps(payload, ensure_ascii=False)
                yield f"event: {event_name}\ndata: {encoded}\n\n"
        except Exception as err:
            err_payload = json.dumps(
                {
                    "type": "error",
                    "code": "STREAM_PIPELINE_ERROR",
                    "message": str(err),
                },
                ensure_ascii=False,
            )
            yield f"event: error\ndata: {err_payload}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post(
    "/internal/v1/chess/benchmarks/run",
    response_model=ChessBenchmarkReport,
    dependencies=[Depends(verify_internal_secret)],
)
def post_run_benchmarks(req: BenchmarkRunRequest) -> ChessBenchmarkReport:
    return run_benchmark_suite(mode=req.mode, max_items=req.maxItems)
