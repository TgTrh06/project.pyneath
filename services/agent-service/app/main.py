from __future__ import annotations

import json
from typing import Iterator

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.responses import StreamingResponse

from .security import verify_internal_secret
from .socratic.benchmarks import run_benchmark_suite
from .socratic.graph import (
    PromptInjectionError,
    analyze_custom_problem,
    run_socratic_turn,
    stream_socratic_turn,
)
from .socratic.knowledge_graph import build_knowledge_graph, get_kg_backend_status
from .socratic.models import (
    BenchmarkReport,
    BenchmarkRunRequest,
    KgGraph,
    ProblemAnalyzeRequest,
    ProblemAnalyzeResponse,
    SocraticTurnRequest,
    SocraticTurnResponse,
)

app = FastAPI(
    title="VIN-02 Pyneath Socratic Studio Compute Engine",
    version="3.0.0",
)


@app.get("/health")
def health() -> dict:
    kg_backend = get_kg_backend_status()
    return {
        "status": "ok",
        "service": "pyneath-socratic-agent",
        "contractVersion": "3.0.0",
        "kgBackend": kg_backend,
        "capabilities": [
            "deterministic_corbett_anderson_bkt",
            "hint_discounted_transition",
            "zpd_18_node_knowledge_graph",
            "neo4j_cypher_with_memory_fallback",
            "eedi_20_misconception_detector",
            "dual_layer_sympy_injection_guardrail",
            "langgraph_3_agent_react_pipeline",
            "safe_stage_sse_streaming",
            "custom_problem_ingestion",
            "automated_benchmark_lab",
        ],
    }


@app.get(
    "/internal/v1/socratic/kg",
    response_model=KgGraph,
    dependencies=[Depends(verify_internal_secret)],
)
def get_socratic_kg() -> KgGraph:
    return build_knowledge_graph()


@app.post(
    "/internal/v1/socratic/turn",
    response_model=SocraticTurnResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_socratic_turn(req: SocraticTurnRequest) -> SocraticTurnResponse:
    try:
        return run_socratic_turn(req, allow_live=True)
    except KeyError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "UNKNOWN_CONCEPT", "message": str(err)},
        ) from err


@app.post(
    "/internal/v1/socratic/turn/stream",
    dependencies=[Depends(verify_internal_secret)],
)
def post_socratic_turn_stream(req: SocraticTurnRequest) -> StreamingResponse:
    def event_generator() -> Iterator[str]:
        try:
            for event_name, payload in stream_socratic_turn(req, allow_live=True):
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
    "/internal/v1/socratic/problem/analyze",
    response_model=ProblemAnalyzeResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_analyze_problem(req: ProblemAnalyzeRequest) -> ProblemAnalyzeResponse:
    try:
        return analyze_custom_problem(req, allow_live=True)
    except PromptInjectionError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "PROMPT_INJECTION_DETECTED",
                "message": "Custom problem prompt triggered Layer-1 prompt-injection firewall.",
                "patterns": err.patterns,
            },
        ) from err


@app.post(
    "/internal/v1/socratic/benchmarks/run",
    response_model=BenchmarkReport,
    dependencies=[Depends(verify_internal_secret)],
)
def post_run_benchmarks(req: BenchmarkRunRequest) -> BenchmarkReport:
    return run_benchmark_suite(mode=req.mode, max_items=req.maxItems)
