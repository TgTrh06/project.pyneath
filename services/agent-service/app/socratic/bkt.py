from __future__ import annotations

import math
from typing import Iterable

from .models import BktMathTrace, BktParams, HintLevel, ZpdStatus

HINT_DISCOUNT: dict[int, float] = {
    1: 1.00,
    2: 0.75,
    3: 0.50,
    4: 0.35,
}

MASTERY_MIN = 0.01
MASTERY_MAX = 0.99
ZPD_PREREQ_THRESHOLD = 0.70
ZPD_MASTERED_THRESHOLD = 0.85
ZPD_READY_MIN = 0.35


def clamp_mastery(value: float) -> float:
    val = float(value)
    if not math.isfinite(val):
        raise ValueError(f"Mastery probability must be finite, got {value!r}")
    return round(max(MASTERY_MIN, min(MASTERY_MAX, val)), 6)


def validate_bkt_params(params: BktParams) -> BktParams:
    for field_name, val in (
        ("pL0", params.pL0),
        ("pT", params.pT),
        ("pG", params.pG),
        ("pS", params.pS),
    ):
        if not math.isfinite(float(val)):
            raise ValueError(f"{field_name} must be finite, got {val!r}")
    if not (0.0 < params.pG < 0.5):
        raise ValueError(f"pG must satisfy 0 < pG < 0.5, got {params.pG}")
    if not (0.0 < params.pS < 0.5):
        raise ValueError(f"pS must satisfy 0 < pS < 0.5, got {params.pS}")
    if params.pG + params.pS >= 1.0:
        raise ValueError(f"pG + pS must be < 1.0, got {params.pG + params.pS}")
    if not (MASTERY_MIN <= params.pL0 <= MASTERY_MAX):
        raise ValueError(f"pL0 must be in [0.01, 0.99], got {params.pL0}")
    if not (MASTERY_MIN <= params.pT <= MASTERY_MAX):
        raise ValueError(f"pT must be in [0.01, 0.99], got {params.pT}")
    return params


def classify_zpd_status(
    mastery: float,
    prerequisite_masteries: Iterable[float] = (),
) -> ZpdStatus:
    for prereq_p in prerequisite_masteries:
        if prereq_p < ZPD_PREREQ_THRESHOLD:
            return "locked"
    if mastery >= ZPD_MASTERED_THRESHOLD:
        return "mastered"
    if mastery >= ZPD_READY_MIN:
        return "zpd_ready"
    return "needs_remediation"


def update_bkt_mastery(
    *,
    concept_id: str,
    concept_title: str,
    prior_mastery: float,
    is_correct: bool,
    hint_level: HintLevel,
    params: BktParams,
    prerequisite_masteries: Iterable[float] = (),
) -> BktMathTrace:
    """Deterministic Corbett-Anderson 4-parameter BKT update with Hint-Discounted Transition."""
    validate_bkt_params(params)

    p_prev = clamp_mastery(prior_mastery)
    prereqs_list = list(prerequisite_masteries)
    zpd_before = classify_zpd_status(p_prev, prereqs_list)

    discount = HINT_DISCOUNT[int(hint_level)]
    effective_pT = round(params.pT * discount, 6)

    if is_correct:
        numerator = p_prev * (1.0 - params.pS)
        denominator = numerator + (1.0 - p_prev) * params.pG
        posterior = numerator / denominator if denominator > 0 else p_prev
        evidence_formula = (
            f"P(L_{{t-1}} | obs=1) = "
            f"[{p_prev:.4f} * (1 - {params.pS:.2f})] / "
            f"[{p_prev:.4f} * (1 - {params.pS:.2f}) + (1 - {p_prev:.4f}) * {params.pG:.2f}] "
            f"= {posterior:.4f}"
        )
    else:
        numerator = p_prev * params.pS
        denominator = numerator + (1.0 - p_prev) * (1.0 - params.pG)
        posterior = numerator / denominator if denominator > 0 else p_prev
        evidence_formula = (
            f"P(L_{{t-1}} | obs=0) = "
            f"[{p_prev:.4f} * {params.pS:.2f}] / "
            f"[{p_prev:.4f} * {params.pS:.2f} + (1 - {p_prev:.4f}) * (1 - {params.pG:.2f})] "
            f"= {posterior:.4f}"
        )

    posterior_rounded = round(posterior, 6)
    raw_updated = posterior + (1.0 - posterior) * effective_pT
    updated = clamp_mastery(raw_updated)
    zpd_after = classify_zpd_status(updated, prereqs_list)

    formula_steps = [
        f"Prior mastery P(L_{{t-1}}) = {p_prev:.4f} (ZPD: {zpd_before})",
        f"Hint-Discounted Transition (L{hint_level}, d={discount:.2f}): P(T_eff) = {params.pT:.2f} * {discount:.2f} = {effective_pT:.4f}",
        evidence_formula,
        (
            f"P(L_t) = clamp({posterior_rounded:.4f} + (1 - {posterior_rounded:.4f}) * {effective_pT:.4f}, "
            f"0.01, 0.99) = {updated:.4f} (ZPD: {zpd_after})"
        ),
    ]

    return BktMathTrace(
        conceptId=concept_id,
        conceptTitle=concept_title,
        isCorrect=is_correct,
        hintLevelUsed=hint_level,
        hintDiscount=discount,
        effectivePT=effective_pT,
        priorMastery=p_prev,
        posteriorEvidence=posterior_rounded,
        updatedMastery=updated,
        formulaSteps=formula_steps,
        zpdStatusBefore=zpd_before,
        zpdStatusAfter=zpd_after,
        params=params,
    )
