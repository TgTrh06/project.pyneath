from __future__ import annotations

from .contracts import AgentPlanResponse, AgentWorkspaceSnapshot
from .graph_state import DecomposerFn
from .langgraph_workflow import execute_agent_graph


def run_neuro_symbolic_pipeline(
    snapshot: AgentWorkspaceSnapshot,
    decomposer_fn: DecomposerFn | None = None,
    max_loops: int = 3,
) -> AgentPlanResponse:
    """Execute the Week-3 LangGraph Neuro-Symbolic state graph and return a verified plan."""
    return execute_agent_graph(snapshot, decomposer_fn=decomposer_fn, max_loops=max_loops)
