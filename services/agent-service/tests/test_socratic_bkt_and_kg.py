from __future__ import annotations

import os
import pytest

from app.socratic.bkt import (
    HINT_DISCOUNT,
    classify_zpd_status,
    update_bkt_mastery,
    validate_bkt_params,
)
from app.socratic.knowledge_graph import (
    CONCEPT_SPECS,
    build_knowledge_graph,
    find_weakest_prerequisite,
    query_prerequisite_chain,
    validate_dag,
)
from app.socratic.models import BktParams


def test_bkt_parameter_validation_and_bounds() -> None:
    valid = BktParams(pL0=0.30, pT=0.20, pG=0.15, pS=0.10)
    assert validate_bkt_params(valid) == valid

    with pytest.raises(ValueError):
        BktParams(pL0=0.30, pT=0.20, pG=0.55, pS=0.10)

    bad_sum = BktParams.model_construct(pL0=0.30, pT=0.20, pG=0.6, pS=0.4)
    with pytest.raises(ValueError):
        validate_bkt_params(bad_sum)


def test_bkt_corbett_anderson_exact_math_and_hint_discount() -> None:
    params = BktParams(pL0=0.30, pT=0.25, pG=0.15, pS=0.10)

    t_l1 = update_bkt_mastery(
        concept_id="alg_linear_eq",
        concept_title="Linear Equations",
        prior_mastery=0.40,
        is_correct=True,
        hint_level=1,
        params=params,
    )
    t_l4 = update_bkt_mastery(
        concept_id="alg_linear_eq",
        concept_title="Linear Equations",
        prior_mastery=0.40,
        is_correct=True,
        hint_level=4,
        params=params,
    )

    assert t_l1.hintDiscount == HINT_DISCOUNT[1] == 1.0
    assert t_l4.hintDiscount == HINT_DISCOUNT[4] == 0.35
    assert t_l1.effectivePT == pytest.approx(0.25, abs=1e-6)
    assert t_l4.effectivePT == pytest.approx(0.0875, abs=1e-6)
    assert t_l1.posteriorEvidence == t_l4.posteriorEvidence
    assert t_l1.updatedMastery > t_l4.updatedMastery
    assert len(t_l1.formulaSteps) == 4

    # Clamping bounds [0.01, 0.99]
    t_low = update_bkt_mastery(
        concept_id="alg_linear_eq",
        concept_title="Linear Equations",
        prior_mastery=0.001,
        is_correct=False,
        hint_level=4,
        params=params,
    )
    assert 0.01 <= t_low.updatedMastery <= 0.99

    t_high = update_bkt_mastery(
        concept_id="alg_linear_eq",
        concept_title="Linear Equations",
        prior_mastery=0.999,
        is_correct=True,
        hint_level=1,
        params=params,
    )
    assert t_high.updatedMastery == 0.99


def test_zpd_classification_rules() -> None:
    assert classify_zpd_status(0.90, [0.75, 0.80]) == "mastered"
    assert classify_zpd_status(0.55, [0.70]) == "zpd_ready"
    assert classify_zpd_status(0.25, [0.70]) == "needs_remediation"
    assert classify_zpd_status(0.90, [0.69]) == "locked"


def test_kg_18_nodes_4_tiers_acyclic_and_neo4j_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("NEO4J_URI", raising=False)
    topo = validate_dag()
    assert len(topo) == 18
    assert len(CONCEPT_SPECS) == 18

    expected_ids = {
        "alg_linear_eq",
        "alg_quadratics",
        "alg_inequalities",
        "func_domain_range",
        "calc_limits",
        "calc_derivatives_basic",
        "calc_chain_rule",
        "linalg_vectors_dot",
        "prob_counting_bayes",
        "calc_optimization",
        "calc_integration_sub",
        "calc_integration_parts",
        "linalg_matrices_det",
        "linalg_eigen",
        "calc_ode_first_order",
        "calc_multivar_grad",
        "prob_random_vars",
        "proof_induction_logic",
    }
    assert {c.id for c in CONCEPT_SPECS} == expected_ids
    assert {c.tier for c in CONCEPT_SPECS} == {1, 2, 3, 4}

    kg = build_knowledge_graph()
    assert kg.backend == "memory_fallback"
    assert len(kg.nodes) == 18
    assert len(kg.edges) > 0

    chain, backend = query_prerequisite_chain("calc_optimization")
    assert backend == "memory_fallback"
    assert "calc_chain_rule" in chain
    assert "calc_derivatives_basic" in chain

    # Unreachable Neo4j URI gracefully falls back to memory_fallback
    monkeypatch.setenv("NEO4J_URI", "bolt://127.0.0.1:19999")
    kg_unreachable = build_knowledge_graph()
    assert kg_unreachable.backend == "memory_fallback"

    # Weakest prerequisite suggestion
    weak = find_weakest_prerequisite("calc_chain_rule", {"calc_derivatives_basic": 0.40, "func_domain_range": 0.85})
    assert weak == "calc_derivatives_basic"
