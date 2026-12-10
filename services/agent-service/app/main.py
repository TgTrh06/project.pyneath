from fastapi import Depends, FastAPI
from fastapi.responses import StreamingResponse
from .contracts import AgentHealth, AgentPlanResponse, AgentWorkspaceSnapshot
from .langgraph_workflow import execute_agent_graph, stream_agent_graph
from .security import verify_internal_secret

app = FastAPI(
    title="Pyneath Agent Compute Service",
    version="1.0.0",
)


@app.get("/health", response_model=AgentHealth)
def health() -> AgentHealth:
    return AgentHealth(
        status="ok",
        service="pyneath-agent-service",
        contractVersion="1.0.0",
        capabilities=[
            "pydantic_strict_contracts",
            "dag_cycle_check",
            "empirical_bayes_calibrator",
            "ortools_cpsat_scheduler",
            "deterministic_critic_verifier",
            "langgraph_state_graph",
            "sse_execution_trace",
        ],
    )


@app.post(
    "/internal/v1/plan",
    response_model=AgentPlanResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def propose_plan(snapshot: AgentWorkspaceSnapshot) -> AgentPlanResponse:
    return execute_agent_graph(snapshot)


@app.post(
    "/internal/v1/plan/stream",
    dependencies=[Depends(verify_internal_secret)],
)
def stream_plan(snapshot: AgentWorkspaceSnapshot) -> StreamingResponse:
    return StreamingResponse(
        stream_agent_graph(snapshot),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
