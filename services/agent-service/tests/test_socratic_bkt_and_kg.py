from __future__ import annotations

import pytest

from app.socratic.bkt import (
    HINT_DISCOUNT,
    classify_zpd_status,
    clamp_mastery,
    update_bkt_mastery,
    validate_bkt_params,
)
from app.socratic.knowledge_graph import (
    CHAPTER_TITLES,
    CONCEPT_SPECS,
    SKILL_SPECS,
    TOPO_ORDER,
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

    with pytest.raises(ValueError):
        clamp_mastery(float("nan"))
    with pytest.raises(ValueError):
        clamp_mastery(float("inf"))


def test_bkt_corbett_anderson_exact_math_and_hint_discount() -> None:
    params = BktParams(pL0=0.30, pT=0.25, pG=0.15, pS=0.10)

    t_l1 = update_bkt_mastery(
        skill_id="chess_hanging_piece",
        skill_title="Hanging Piece",
        prior_mastery=0.40,
        is_correct=True,
        hint_level=1,
        params=params,
    )
    t_l4 = update_bkt_mastery(
        skill_id="chess_hanging_piece",
        skill_title="Hanging Piece",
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

    t_low = update_bkt_mastery(
        skill_id="chess_hanging_piece",
        skill_title="Hanging Piece",
        prior_mastery=0.001,
        is_correct=False,
        hint_level=4,
        params=params,
    )
    assert 0.01 <= t_low.updatedMastery <= 0.99

    t_high = update_bkt_mastery(
        skill_id="chess_hanging_piece",
        skill_title="Hanging Piece",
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
    assert classify_zpd_status(0.90, [0.6999]) == "locked"


def test_kg_16_chess_skills_4_chapters_21_edges_acyclic_and_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("NEO4J_URI", raising=False)
    topo = validate_dag()
    assert len(topo) == 16
    assert len(TOPO_ORDER) == 16
    assert len(SKILL_SPECS) == 16
    assert len(CONCEPT_SPECS) == 16

    expected_ids = {
        "chess_hanging_piece",
        "chess_mate_in_one",
        "chess_back_rank_mate",
        "chess_stalemate_trap",
        "chess_knight_fork",
        "chess_queen_double_attack",
        "chess_absolute_pin",
        "chess_skewer_discovered",
        "chess_center_development",
        "chess_king_safety_castling",
        "chess_remove_defender",
        "chess_deflection_decoy",
        "chess_passed_pawn_promotion",
        "chess_king_opposition",
        "chess_mate_in_two",
        "chess_tactical_sacrifice",
    }
    assert {s.id for s in SKILL_SPECS} == expected_ids
    assert {s.tier for s in SKILL_SPECS} == {1, 2, 3, 4}
    assert {s.chapter_number for s in SKILL_SPECS} == {1, 2, 3, 4}
    assert set(CHAPTER_TITLES.keys()) == {1, 2, 3, 4}

    pos = {sid: idx for idx, sid in enumerate(topo)}
    for s in SKILL_SPECS:
        for pid in s.prerequisite_ids:
            assert pos[pid] < pos[s.id]

    kg = build_knowledge_graph()
    assert kg.backend == "memory_fallback"
    assert len(kg.nodes) == 16
    assert len(kg.edges) == 22

    chain, backend = query_prerequisite_chain("chess_tactical_sacrifice")
    assert backend == "memory_fallback"
    assert "chess_mate_in_two" in chain
    assert "chess_hanging_piece" in chain

    monkeypatch.setenv("NEO4J_URI", "bolt://127.0.0.1:19999")
    kg_unreachable = build_knowledge_graph()
    assert kg_unreachable.backend == "memory_fallback"

    weak = find_weakest_prerequisite(
        "chess_deflection_decoy",
        {"chess_remove_defender": 0.40, "chess_skewer_discovered": 0.85},
    )
    assert weak == "chess_remove_defender"
