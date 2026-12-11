from __future__ import annotations

from pathlib import Path
from benchmarks.tier3_pilot_analysis import (
    analyze_pilot_records,
    compute_sus_score,
    format_tier3_markdown,
    synthetic_pilot_cohort,
)


def test_brooke_sus_scoring_boundaries() -> None:
    assert compute_sus_score([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]) == 100.0
    assert compute_sus_score([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]) == 0.0
    assert compute_sus_score([3] * 10) == 50.0


def test_tier3_analysis_computes_ci_cronbach_and_markdown(tmp_path: Path) -> None:
    rows = synthetic_pilot_cohort()
    summary = analyze_pilot_records(rows)

    assert summary["participantCount"] == 10
    assert summary["sus"]["mean"] >= 75.0
    assert summary["sus"]["ci95_low"] < summary["sus"]["mean"] < summary["sus"]["ci95_high"]
    alpha = summary["sus"]["cronbachAlpha"]
    assert alpha is not None and -1.0 <= alpha <= 1.0
    assert summary["behavioral"]["planAcceptanceRatePct"]["mean"] > 70.0

    md = format_tier3_markdown(summary)
    assert "SUS Score" in md
    assert "Raw NASA-TLX" in md
    assert "Plan Acceptance Rate" in md
    assert (tmp_path / "noop").parent == tmp_path
