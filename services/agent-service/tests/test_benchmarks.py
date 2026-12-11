from __future__ import annotations

from benchmarks.ablation_14day_simulation import simulate_configuration
from benchmarks.rag_dag_benchmark import run_rag_dag_benchmark


def test_tier1_rag_dag_benchmark_runs_cleanly_and_hybrid_leads() -> None:
    report = run_rag_dag_benchmark()
    assert report.document_count == 32
    assert report.query_count == 64
    assert report.dag_validity_rate == 100.0

    by_method = {item.method: item for item in report.retrieval}
    hybrid = by_method["Hybrid RRF (k=60)"]
    dense = by_method["Dense-only (Cosine Vector)"]
    assert hybrid.mrr >= dense.mrr
    assert hybrid.recall_at_5 >= dense.recall_at_5


def test_tier2_14day_ablation_confirms_zero_violations_and_lower_mape() -> None:
    b1 = simulate_configuration("B1", "Baseline 1", days=14)
    pyneath = simulate_configuration("Pyneath", "Pyneath Full", days=14)

    assert b1.constraint_violation_rate > 0.0
    assert pyneath.constraint_violation_rate == 0.0
    assert pyneath.time_estimation_mape < b1.time_estimation_mape
    assert pyneath.deadline_miss_rate < b1.deadline_miss_rate
