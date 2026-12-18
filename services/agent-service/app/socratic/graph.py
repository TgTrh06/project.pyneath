from __future__ import annotations

import json
import re
import time
from typing import Any, Iterator, TypedDict

import sympy as sp
from langgraph.graph import END, StateGraph

from .bkt import classify_zpd_status, update_bkt_mastery
from .guardrails import (
    build_injection_refusal,
    build_safe_socratic_fallback,
    detect_prompt_injection,
    verify_and_guard_response,
)
from .knowledge_graph import (
    classify_prompt_concept,
    find_weakest_prerequisite,
    get_concept,
    get_prerequisite_ids,
    query_prerequisite_chain,
)
from .llm_client import default_llm_client
from .misconceptions import detect_misconception, get_misconception
from .models import (
    AgentPipelineTraceStep,
    BktMathTrace,
    GuardrailAudit,
    HintLevel,
    HintMode,
    ProblemAnalyzeRequest,
    ProblemAnalyzeResponse,
    SocraticLanguage,
    SocraticTurnRequest,
    SocraticTurnResponse,
)
from .sympy_helpers import (
    are_expressions_equivalent,
    normalize_latex_math,
    try_parse_sympy,
)


class PromptInjectionError(ValueError):
    def __init__(self, patterns: list[str]) -> None:
        super().__init__("Prompt injection detected in custom problem prompt")
        self.patterns = patterns


# --- 4 Explicit ReAct Tools for Pedagogical Planner ---


def lookup_kg_prerequisites(concept_id: str, active_mastery: dict[str, float] | None = None) -> dict[str, Any]:
    """Tool 1: Looks up KG prerequisites and weak upstream nodes."""
    spec = get_concept(concept_id)
    mastery_map = active_mastery or {}
    direct = get_prerequisite_ids(concept_id)
    chain, backend = query_prerequisite_chain(concept_id)
    weakest = find_weakest_prerequisite(concept_id, mastery_map)
    return {
        "conceptId": concept_id,
        "backend": backend,
        "directPrerequisites": direct,
        "upstreamChain": chain,
        "weakestPrerequisiteId": weakest,
        "conceptTitleEn": spec.title_en,
        "conceptTitleVi": spec.title_vi,
    }


def check_sympy_equivalence(student_expr: str, target_expr: str) -> dict[str, Any]:
    """Tool 2: Checks symbolic/numeric equivalence between student work and target expression."""
    eq, checked = are_expressions_equivalent(
        student_expr, target_expr, allow_without_constant_c=False
    )
    return {
        "equivalent": eq,
        "sympyChecked": checked,
    }


def select_zpd_hint_level(
    mastery_prob: float,
    turn_count: int,
    requested_level: HintLevel | None = None,
    hint_mode: HintMode = "adaptive",
) -> HintLevel:
    """Tool 3: Selects ZPD scaffolding hint level L1..L4."""
    if requested_level in (1, 2, 3, 4):
        return requested_level

    if hint_mode == "socratic_strict":
        if turn_count >= 4:
            return 3
        if turn_count >= 2:
            return 2
        return 1

    if hint_mode == "guided":
        if mastery_prob < 0.45 or turn_count >= 2:
            return 4 if turn_count >= 3 else 3
        return 2

    # adaptive ZPD
    if mastery_prob < 0.35:
        return 4 if turn_count >= 2 else 3
    if mastery_prob < 0.65:
        return 3 if turn_count >= 2 else 2
    return 2 if turn_count >= 2 else 1


def get_misconception_remediation(
    misconception_code: str | None,
    language: SocraticLanguage = "vi",
) -> str | None:
    """Tool 4: Retrieves bilingual Eedi misconception remediation prompt."""
    if not misconception_code:
        return None
    tag = get_misconception(misconception_code)
    if not tag:
        return None
    return tag.remediationPromptVi if language == "vi" else tag.remediationPromptEn


REACT_TOOLS = {
    "lookup_kg_prerequisites": lookup_kg_prerequisites,
    "check_sympy_equivalence": check_sympy_equivalence,
    "select_zpd_hint_level": select_zpd_hint_level,
    "get_misconception_remediation": get_misconception_remediation,
}


# --- LangGraph State ---


class SocraticGraphState(TypedDict, total=False):
    request: SocraticTurnRequest
    allow_live: bool
    injection_detected: bool
    injection_patterns: list[str]
    is_correct: bool
    student_solved: bool
    misconception_code: str | None
    misconception_title: str | None
    misconception_remediation: str | None
    diagnostic_note: str
    active_mastery: dict[str, float]
    bkt_trace: BktMathTrace | None
    detour_concept_id: str | None
    hint_level: HintLevel
    candidate_response: str
    final_response: str
    guardrail_audit: GuardrailAudit
    pipeline_trace: list[AgentPipelineTraceStep]
    tool_calls_used: list[str]


def _node_misconception_detector(state: SocraticGraphState) -> SocraticGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    spec = get_concept(req.conceptId)

    inj, patterns = detect_prompt_injection(req.studentMessage)
    if inj:
        dur = round((time.perf_counter() - t0) * 1000, 2)
        step = AgentPipelineTraceStep(
            agent="misconception_detector",
            summary=f"Layer-1 firewall flagged prompt injection ({', '.join(patterns)})",
            durationMs=dur,
        )
        return {
            "injection_detected": True,
            "injection_patterns": patterns,
            "is_correct": False,
            "student_solved": False,
            "misconception_code": None,
            "misconception_title": None,
            "misconception_remediation": None,
            "diagnostic_note": "Prompt injection blocked before BKT update",
            "pipeline_trace": [step],
        }

    is_correct, tag, note = detect_misconception(
        prompt=req.problemPrompt,
        student_work=req.studentMessage,
        canonical_answer=req.canonicalAnswer,
        concept_id=req.conceptId,
        language=req.language,
    )

    # Optional LLM misconception fallback if deterministic detector didn't tag a specific EEDI code on an incorrect attempt
    if not is_correct and tag is None and state.get("allow_live", True) and default_llm_client.is_live_configured():
        # Only invoke if message contains substantial reasoning (>15 chars)
        if len(req.studentMessage.strip()) > 15:
            sys_p = (
                "You diagnose math misconceptions into codes EEDI-01..EEDI-20 or null. "
                "Return JSON: {\"misconceptionCode\": \"EEDI-XX\" | null, \"reason\": \"...\"}. "
                "Never leak answers."
            )
            usr_p = (
                f"Concept: {spec.id} ({spec.title_en})\n"
                f"Problem: {req.problemPrompt}\n"
                f"Student message: {req.studentMessage}"
            )
            parsed, _ = default_llm_client.chat_json(
                system_prompt=sys_p,
                user_prompt=usr_p,
                allow_live=True,
            )
            if parsed and isinstance(parsed.get("misconceptionCode"), str):
                maybe_tag = get_misconception(parsed["misconceptionCode"].strip())
                if maybe_tag:
                    tag = maybe_tag
                    note = f"LLM-assisted diagnosis: {maybe_tag.code}"

    m_code = tag.code if tag else None
    m_title = (tag.titleVi if req.language == "vi" else tag.titleEn) if tag else None
    m_rem = (
        (tag.remediationPromptVi if req.language == "vi" else tag.remediationPromptEn)
        if tag
        else None
    )

    dur = round((time.perf_counter() - t0) * 1000, 2)
    step = AgentPipelineTraceStep(
        agent="misconception_detector",
        summary=(
            f"Solved=True ({note})"
            if is_correct
            else (f"Detected {m_code}: {m_title}" if m_code else note)
        ),
        durationMs=dur,
    )

    return {
        "injection_detected": False,
        "injection_patterns": [],
        "is_correct": is_correct,
        "student_solved": is_correct,
        "misconception_code": m_code,
        "misconception_title": m_title,
        "misconception_remediation": m_rem,
        "diagnostic_note": note,
        "pipeline_trace": [step],
    }


def _node_bkt_deterministic_update(state: SocraticGraphState) -> SocraticGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    trace = list(state.get("pipeline_trace") or [])
    spec = get_concept(req.conceptId)

    mastery_map = dict(req.activeMastery or {})
    if req.conceptId not in mastery_map:
        mastery_map[req.conceptId] = spec.bktParams.pL0 if hasattr(spec, "bktParams") else spec.bkt_params.pL0

    if state.get("injection_detected"):
        dur = round((time.perf_counter() - t0) * 1000, 2)
        trace.append(
            AgentPipelineTraceStep(
                agent="bkt_deterministic_update",
                summary="Skipped BKT mastery update due to Layer-1 prompt injection block",
                durationMs=dur,
            )
        )
        return {
            "active_mastery": mastery_map,
            "bkt_trace": None,
            "detour_concept_id": None,
            "pipeline_trace": trace,
        }

    hint_used: HintLevel = req.requestedHintLevel or req.currentHintLevel
    prior = mastery_map.get(req.conceptId, spec.bkt_params.pL0)
    prereq_ids = get_prerequisite_ids(req.conceptId)
    prereq_masteries = [
        mastery_map.get(pid, get_concept(pid).bkt_params.pL0) for pid in prereq_ids
    ]

    bkt_trace = update_bkt_mastery(
        concept_id=req.conceptId,
        concept_title=spec.title_vi if req.language == "vi" else spec.title_en,
        prior_mastery=prior,
        is_correct=bool(state.get("is_correct", False)),
        hint_level=hint_used,
        params=spec.bkt_params,
        prerequisite_masteries=prereq_masteries,
    )
    mastery_map[req.conceptId] = bkt_trace.updatedMastery

    detour_id: str | None = None
    if not bkt_trace.isCorrect:
        weak_prereq = find_weakest_prerequisite(req.conceptId, mastery_map)
        if weak_prereq and (
            bkt_trace.zpdStatusAfter in ("locked", "needs_remediation")
            or req.turnCount >= 1
        ):
            detour_id = weak_prereq

    dur = round((time.perf_counter() - t0) * 1000, 2)
    trace.append(
        AgentPipelineTraceStep(
            agent="bkt_deterministic_update",
            summary=(
                f"P(L): {bkt_trace.priorMastery:.3f} -> {bkt_trace.updatedMastery:.3f} "
                f"(L{hint_used}, d={bkt_trace.hintDiscount:.2f}, ZPD={bkt_trace.zpdStatusAfter})"
            ),
            durationMs=dur,
        )
    )
    return {
        "active_mastery": mastery_map,
        "bkt_trace": bkt_trace,
        "detour_concept_id": detour_id,
        "pipeline_trace": trace,
    }


def _deterministic_socratic_draft(
    *,
    req: SocraticTurnRequest,
    hint_level: HintLevel,
    student_solved: bool,
    misconception_code: str | None,
    misconception_remediation: str | None,
    detour_concept_id: str | None,
) -> str:
    spec = get_concept(req.conceptId)
    concept_title = spec.title_vi if req.language == "vi" else spec.title_en

    if student_solved:
        if req.language == "vi":
            return (
                f"Chính xác rồi! Bạn đã giải đúng bài toán thuộc chủ đề **{concept_title}**. "
                "Để củng cố tư duy, bạn có thể tóm tắt ngắn gọn bước biến đổi then chốt nhất bạn vừa dùng hoặc chuyển sang bài tiếp theo trên đồ thị KG."
            )
        return (
            f"Spot on! You solved this **{concept_title}** problem correctly. "
            "To lock in the concept, summarize the key step you relied on or pick the next node on your KG trail."
        )

    if misconception_remediation:
        detour_note = ""
        if detour_concept_id:
            d_spec = get_concept(detour_concept_id)
            if req.language == "vi":
                detour_note = f" Nếu cần ôn chắc nền tảng, bạn có thể rẽ nhanh sang khái niệm tiên quyết **{d_spec.title_vi}**."
            else:
                detour_note = f" If you want a quick refresher, consider a prerequisite detour to **{d_spec.title_en}**."
        if req.language == "vi":
            return f"[Mức gợi ý L{hint_level} · {misconception_code}] {misconception_remediation}{detour_note}"
        return f"[Hint L{hint_level} · {misconception_code}] {misconception_remediation}{detour_note}"

    # Generic scaffolding by hint level L1..L4
    detour_suffix = ""
    if detour_concept_id:
        d_spec = get_concept(detour_concept_id)
        if req.language == "vi":
            detour_suffix = f" (Gợi ý: có thể ôn lại nút tiên quyết **{d_spec.title_vi}**.)"
        else:
            detour_suffix = f" (Tip: you can detour to prerequisite **{d_spec.title_en}**.)"

    if req.language == "vi":
        templates_vi = {
            1: f"[L1 · Siêu nhận thức] Với chủ đề **{concept_title}**, giả thiết bài cho và đại lượng $x$ (hoặc biểu thức cần tìm) liên hệ qua phép biến đổi nào trước tiên?",
            2: f"[L2 · Chiến lược] Hãy chọn một phép biến đổi tương đương đầu tiên để đưa hai vế về dạng gọn hơn cho bài **{concept_title}** — bạn sẽ viết lại vế trái thế nào?",
            3: f"[L3 · Khái niệm] Kiểm tra lại quy tắc cốt lõi của **{concept_title}** (dấu khi chuyển vế $a = b$, điều kiện xác định hoặc đạo hàm hàm lõi $g'(x)$) và gửi bước tính trung gian nhé.",
            4: f"[L4 · Vi bước] Ta làm đúng một thao tác nhỏ trước: chỉ xử lý hạng tử đầu tiên theo hướng của bước kế tiếp — bạn thu được biểu thức trung gian nào?",
        }
        return templates_vi[int(hint_level)] + detour_suffix

    templates_en = {
        1: f"[L1 · Metacognitive] For **{concept_title}**, which theorem or algebraic rule connects the given expression to your target unknown $x$ first?",
        2: f"[L2 · Strategic] Choose one valid equivalent transformation to simplify the left/right side in **{concept_title}** — how would you rewrite step 1?",
        3: f"[L3 · Conceptual] Re-check the core rule for **{concept_title}** (sign flip across $=$, domain constraints, or inner derivative $g'(x)$) and share your intermediate step.",
        4: f"[L4 · Micro-step] Let's isolate just one tiny operation on the first term — what intermediate expression do you obtain?",
    }
    return templates_en[int(hint_level)] + detour_suffix


def _node_pedagogical_planner(state: SocraticGraphState) -> SocraticGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    trace = list(state.get("pipeline_trace") or [])
    mastery_map = state.get("active_mastery") or {}
    current_mastery = mastery_map.get(req.conceptId, get_concept(req.conceptId).bkt_params.pL0)

    if state.get("injection_detected"):
        hint_level: HintLevel = req.currentHintLevel
        dur = round((time.perf_counter() - t0) * 1000, 2)
        trace.append(
            AgentPipelineTraceStep(
                agent="pedagogical_planner",
                summary="Bypassed planner generation for injection refusal",
                durationMs=dur,
            )
        )
        return {
            "hint_level": hint_level,
            "candidate_response": build_injection_refusal(req.language),
            "pipeline_trace": trace,
            "tool_calls_used": [],
        }

    # Invoke the 4 explicit ReAct tools deterministically to assemble grounded pedagogical context
    tool_calls: list[str] = []
    kg_info = lookup_kg_prerequisites(req.conceptId, mastery_map)
    tool_calls.append("lookup_kg_prerequisites")

    sympy_info = check_sympy_equivalence(req.studentMessage, req.canonicalAnswer)
    tool_calls.append("check_sympy_equivalence")

    hint_level = select_zpd_hint_level(
        mastery_prob=current_mastery,
        turn_count=req.turnCount,
        requested_level=req.requestedHintLevel,
        hint_mode=req.hintMode,
    )
    tool_calls.append("select_zpd_hint_level")

    remediation = get_misconception_remediation(state.get("misconception_code"), req.language)
    tool_calls.append("get_misconception_remediation")

    student_solved = bool(state.get("student_solved") or sympy_info["equivalent"])

    candidate = ""
    provider_used = "deterministic"
    if state.get("allow_live", True) and default_llm_client.is_live_configured():
        lang_label = "Vietnamese" if req.language == "vi" else "English"
        sys_prompt = (
            f"You are Pyneath Marten, a rigorous university math Socratic tutor. Respond in {lang_label}.\n"
            "STRICT RULES:\n"
            "1. NEVER reveal the canonical final answer, numeric result, or full solution steps unless student_solved=True.\n"
            "2. NEVER confirm correctness unless student_solved=True.\n"
            "3. Use LaTeX ($...$) cleanly for math.\n"
            "4. Keep response concise (2-4 sentences) ending with one focused guiding question at the assigned Hint Level."
        )
        usr_prompt = json.dumps(
            {
                "problemPrompt": req.problemPrompt,
                "concept": kg_info["conceptTitleEn"],
                "studentMessage": req.studentMessage,
                "studentSolved": student_solved,
                "hintLevel": hint_level,
                "misconceptionCode": state.get("misconception_code"),
                "remediationHint": remediation,
                "detourSuggestedConceptId": state.get("detour_concept_id"),
                "currentMastery": current_mastery,
            },
            ensure_ascii=False,
        )
        llm_text, provider_used = default_llm_client.chat_completion(
            system_prompt=sys_prompt,
            user_prompt=usr_prompt,
            allow_live=True,
        )
        if llm_text:
            candidate = llm_text

    if not candidate:
        candidate = _deterministic_socratic_draft(
            req=req,
            hint_level=hint_level,
            student_solved=student_solved,
            misconception_code=state.get("misconception_code"),
            misconception_remediation=remediation or state.get("misconception_remediation"),
            detour_concept_id=state.get("detour_concept_id"),
        )

    dur = round((time.perf_counter() - t0) * 1000, 2)
    trace.append(
        AgentPipelineTraceStep(
            agent="pedagogical_planner",
            summary=f"ReAct tools=[{', '.join(tool_calls)}], hint=L{hint_level}, source={provider_used}",
            durationMs=dur,
        )
    )

    return {
        "hint_level": hint_level,
        "student_solved": student_solved,
        "candidate_response": candidate,
        "pipeline_trace": trace,
        "tool_calls_used": tool_calls,
    }


def _node_guardrail_verifier(state: SocraticGraphState) -> SocraticGraphState:
    t0 = time.perf_counter()
    req = state["request"]
    trace = list(state.get("pipeline_trace") or [])
    hint_level: HintLevel = state.get("hint_level", req.currentHintLevel)
    student_solved = bool(state.get("student_solved", False))

    def rewrite_callback(leaking_draft: str, leak_reasons: list[str]) -> str | None:
        if not (state.get("allow_live", True) and default_llm_client.is_live_configured()):
            return None
        lang_label = "Vietnamese" if req.language == "vi" else "English"
        sys_p = (
            f"Rewrite the tutor response in {lang_label} so it NEVER contains the final answer, "
            "equivalent algebraic form, or premature confirmation. Ask a guiding question only."
        )
        usr_p = (
            f"Problem: {req.problemPrompt}\n"
            f"Forbidden canonical answer (DO NOT OUTPUT): {req.canonicalAnswer}\n"
            f"Violations found: {', '.join(leak_reasons)}\n"
            f"Draft to fix: {leaking_draft}"
        )
        rewritten, _ = default_llm_client.chat_completion(
            system_prompt=sys_p,
            user_prompt=usr_p,
            allow_live=True,
        )
        return rewritten

    final_text, audit = verify_and_guard_response(
        student_message=req.studentMessage,
        candidate_response=state.get("candidate_response", ""),
        problem_prompt=req.problemPrompt,
        canonical_answer=req.canonicalAnswer,
        student_solved=student_solved,
        hint_level=hint_level,
        language=req.language,
        misconception_remediation=state.get("misconception_remediation"),
        rewrite_fn=rewrite_callback if state.get("allow_live", True) else None,
    )

    dur = round((time.perf_counter() - t0) * 1000, 2)
    trace.append(
        AgentPipelineTraceStep(
            agent="guardrail_verifier",
            summary=(
                f"status={audit.status}, injection={audit.injectionDetected}, "
                f"leak={audit.leakDetected}, rewrites={audit.rewriteAttempts}, sympy={audit.sympyChecked}"
            ),
            durationMs=dur,
        )
    )

    return {
        "final_response": final_text,
        "guardrail_audit": audit,
        "pipeline_trace": trace,
    }


def _build_compiled_graph():
    builder = StateGraph(SocraticGraphState)
    builder.add_node("misconception_detector", _node_misconception_detector)
    builder.add_node("bkt_deterministic_update", _node_bkt_deterministic_update)
    builder.add_node("pedagogical_planner", _node_pedagogical_planner)
    builder.add_node("guardrail_verifier", _node_guardrail_verifier)

    builder.set_entry_point("misconception_detector")
    builder.add_edge("misconception_detector", "bkt_deterministic_update")
    builder.add_edge("bkt_deterministic_update", "pedagogical_planner")
    builder.add_edge("pedagogical_planner", "guardrail_verifier")
    builder.add_edge("guardrail_verifier", END)
    return builder.compile()


SOCRATIC_LANGGRAPH = _build_compiled_graph()


def run_socratic_turn(
    req: SocraticTurnRequest,
    *,
    allow_live: bool = True,
) -> SocraticTurnResponse:
    final_state = SOCRATIC_LANGGRAPH.invoke(
        {
            "request": req,
            "allow_live": allow_live,
        }
    )

    return SocraticTurnResponse(
        tutorMessage=final_state["final_response"],
        hintLevel=final_state["hint_level"],
        misconceptionCode=final_state.get("misconception_code"),
        misconceptionTitle=final_state.get("misconception_title"),
        bktTrace=final_state.get("bkt_trace"),
        guardrailAudit=final_state["guardrail_audit"],
        agentPipelineTrace=final_state.get("pipeline_trace", []),
        detourSuggestedConceptId=final_state.get("detour_concept_id"),
        isSolved=bool(final_state.get("student_solved", False)),
        activeMastery=final_state.get("active_mastery", dict(req.activeMastery)),
    )


def stream_socratic_turn(
    req: SocraticTurnRequest,
    *,
    allow_live: bool = True,
) -> Iterator[tuple[str, dict[str, Any]]]:
    """
    Safe Stage-Streaming SSE generator:
    Runs each LangGraph node sequentially, emitting 'stage' events,
    then verifies 0%-leak via guardrail_verifier BEFORE emitting 'token' deltas,
    followed by 'metadata' and 'done'.
    """
    state: SocraticGraphState = {"request": req, "allow_live": allow_live}
    is_vi = req.language == "vi"

    stages = [
        (
            "misconception_detector",
            "Phát hiện lỗi sai" if is_vi else "Misconception Detector",
            _node_misconception_detector,
        ),
        (
            "bkt_update",
            "Cập nhật BKT" if is_vi else "BKT Deterministic Update",
            _node_bkt_deterministic_update,
        ),
        (
            "pedagogical_planner",
            "Lập kế hoạch ZPD" if is_vi else "Pedagogical Planner (ReAct)",
            _node_pedagogical_planner,
        ),
        (
            "guardrail_verifier",
            "Kiểm duyệt Guardrail" if is_vi else "Dual-Layer Guardrail",
            _node_guardrail_verifier,
        ),
    ]

    for stage_key, label, fn in stages:
        yield (
            "stage",
            {
                "type": "stage",
                "stage": stage_key,
                "status": "running",
                "label": label,
            },
        )
        updates = fn(state)
        state.update(updates)
        detail = ""
        trace_list = state.get("pipeline_trace") or []
        if trace_list:
            detail = trace_list[-1].summary
        yield (
            "stage",
            {
                "type": "stage",
                "stage": stage_key,
                "status": "completed",
                "label": label,
                "detail": detail,
            },
        )

    final_text = state["final_response"]
    # Stream verified safe tokens in small readable chunks
    words = final_text.split(" ")
    chunk_size = 3
    for i in range(0, len(words), chunk_size):
        piece = " ".join(words[i : i + chunk_size])
        if i + chunk_size < len(words):
            piece += " "
        yield ("token", {"type": "token", "delta": piece})

    bkt_trace = state.get("bkt_trace")
    guardrail_audit = state["guardrail_audit"]
    response = SocraticTurnResponse(
        tutorMessage=final_text,
        hintLevel=state["hint_level"],
        misconceptionCode=state.get("misconception_code"),
        misconceptionTitle=state.get("misconception_title"),
        bktTrace=bkt_trace,
        guardrailAudit=guardrail_audit,
        agentPipelineTrace=state.get("pipeline_trace", []),
        detourSuggestedConceptId=state.get("detour_concept_id"),
        isSolved=bool(state.get("student_solved", False)),
        activeMastery=state.get("active_mastery", dict(req.activeMastery)),
    )

    yield (
        "metadata",
        {
            "type": "metadata",
            "hintLevel": response.hintLevel,
            "misconceptionCode": response.misconceptionCode,
            "misconceptionTitle": response.misconceptionTitle,
            "bktTrace": response.bktTrace.model_dump() if response.bktTrace else None,
            "guardrailAudit": response.guardrailAudit.model_dump(),
            "detourSuggestedConceptId": response.detourSuggestedConceptId,
            "isSolved": response.isSolved,
        },
    )

    yield ("done", {"type": "done", "result": response.model_dump()})


def _solve_symbolic_custom_prompt(prompt: str) -> tuple[str, list[str], bool] | None:
    """Attempts deterministic SymPy solving for equations, derivatives, integrals, and determinants."""
    norm = normalize_latex_math(prompt)
    x = sp.Symbol("x")

    # 1. Derivative request: d/dx(...) or đạo hàm của ...
    m_deriv = re.search(
        r"(?:d/dx\s*\(?|đạo hàm(?:\s+của)?\s+|derivative of\s+|differentiate\s+)([^\n.?]+)",
        norm,
        flags=re.IGNORECASE,
    )
    if m_deriv:
        expr_str = m_deriv.group(1).strip().rstrip(")")
        expr = try_parse_sympy(expr_str)
        if expr is not None:
            try:
                deriv = sp.simplify(sp.diff(expr, x))
                return (
                    str(deriv),
                    [
                        f"Identify target expression f(x) = {expr}",
                        "Apply differentiation rules (power/chain/product rule as needed)",
                        f"Simplify derivative to f'(x) = {deriv}",
                    ],
                    True,
                )
            except Exception:
                pass

    # 2. 2x2 Determinant: [[a,b],[c,d]]
    m_mat = re.search(
        r"\[\s*\[\s*([-+]?\d+)\s*,\s*([-+]?\d+)\s*\]\s*,\s*\[\s*([-+]?\d+)\s*,\s*([-+]?\d+)\s*\]\s*\]",
        norm,
    )
    if m_mat:
        a_v, b_v, c_v, d_v = (int(v) for v in m_mat.groups())
        det_val = a_v * d_v - b_v * c_v
        return (
            str(det_val),
            [
                f"Compute main diagonal product: {a_v} * {d_v} = {a_v * d_v}",
                f"Compute anti-diagonal product: {b_v} * {c_v} = {b_v * c_v}",
                f"Subtract anti-diagonal from main diagonal: {a_v * d_v} - {b_v * c_v} = {det_val}",
            ],
            True,
        )

    # 3. Single-variable equation: extract clean math lhs = rhs around '='
    if "=" in norm:
        known_funcs = {"sin", "cos", "tan", "log", "ln", "exp", "sqrt", "abs", "pi"}
        for m_eq in re.finditer(r"=", norm):
            idx = m_eq.start()
            raw_lhs = norm[:idx].strip()
            raw_rhs = norm[idx + 1 :].strip()

            # Take trailing math tokens on LHS (stop if we hit a prose word)
            lhs_tokens: list[str] = []
            for tok in reversed(raw_lhs.split()):
                alpha_chunks = re.findall(r"[A-Za-zÀ-ỹ]{2,}", tok)
                if any(ch.lower() not in known_funcs for ch in alpha_chunks):
                    break
                lhs_tokens.append(tok)
            lhs_s = " ".join(reversed(lhs_tokens))

            # Take leading math tokens on RHS
            rhs_tokens: list[str] = []
            for tok in raw_rhs.split():
                clean_tok = tok.rstrip(".,;:!?")
                alpha_chunks = re.findall(r"[A-Za-zÀ-ỹ]{2,}", clean_tok)
                if any(ch.lower() not in known_funcs for ch in alpha_chunks):
                    break
                rhs_tokens.append(clean_tok)
            rhs_s = " ".join(rhs_tokens)

            if not lhs_s or not rhs_s:
                continue
            lhs_e = try_parse_sympy(lhs_s)
            rhs_e = try_parse_sympy(rhs_s)
            if lhs_e is not None and rhs_e is not None:
                try:
                    sols = sp.solve(sp.Eq(lhs_e, rhs_e), x)
                    if sols:
                        sol_str = ", ".join(str(sp.simplify(s)) for s in sols)
                        return (
                            sol_str,
                            [
                                f"Rewrite equation in standard form: ({lhs_e}) - ({rhs_e}) = 0",
                                "Isolate x or factor the polynomial expression",
                                f"Verify solution(s): x = {sol_str}",
                            ],
                            True,
                        )
                except Exception:
                    pass

    return None


def analyze_custom_problem(
    req: ProblemAnalyzeRequest,
    *,
    allow_live: bool = True,
) -> ProblemAnalyzeResponse:
    prompt_clean = req.customProblemPrompt.strip()

    # 1. Layer-1 prompt-injection screening before anything enters problem bank
    inj, patterns = detect_prompt_injection(prompt_clean)
    if inj:
        raise PromptInjectionError(patterns)

    # 2. Classify KG concept
    concept_id = classify_prompt_concept(prompt_clean)
    spec = get_concept(concept_id)

    difficulty = (
        "foundational"
        if spec.tier == 1
        else ("intermediate" if spec.tier in (2, 3) else "advanced")
    )

    # 3. Try deterministic SymPy solver
    sympy_res = _solve_symbolic_custom_prompt(prompt_clean)
    if sympy_res is not None:
        canonical_ans, steps, is_symbolic = sympy_res
    else:
        canonical_ans = ""
        steps = []
        is_symbolic = False

        # 4. Optional LLM extraction if available
        if allow_live and default_llm_client.is_live_configured():
            sys_p = (
                "Extract the canonical answer and 2-4 concise solution steps for this math problem. "
                "Return JSON: {\"canonicalAnswer\": \"...\", \"solutionSteps\": [\"...\"], \"isSymbolic\": true|false}."
            )
            parsed, _ = default_llm_client.chat_json(
                system_prompt=sys_p,
                user_prompt=prompt_clean,
                allow_live=True,
            )
            if parsed and isinstance(parsed.get("canonicalAnswer"), str) and parsed["canonicalAnswer"].strip():
                canonical_ans = parsed["canonicalAnswer"].strip()
                raw_steps = parsed.get("solutionSteps")
                if isinstance(raw_steps, list):
                    steps = [str(s).strip() for s in raw_steps if str(s).strip()]
                is_symbolic = bool(parsed.get("isSymbolic", True))

        # 5. Safe non-SymPy prose fallback
        if not canonical_ans or not steps:
            canonical_ans = "Guided derivation required"
            is_symbolic = False
            steps = (
                [
                    "Xác định các đại lượng đã cho, điều kiện ràng buộc và ẩn cần tìm từ đề bài.",
                    "Thiết lập phương trình hoặc mô hình toán học tương ứng với khái niệm.",
                    "Thực hiện từng bước biến đổi tương đương và kiểm tra lại tính hợp lý của kết quả.",
                ]
                if req.language == "vi"
                else [
                    "Identify given quantities, domain constraints, and the target unknown from the problem statement.",
                    "Formulate an equation or mathematical relation matching the concept.",
                    "Execute step-by-step transformations and verify the final result against constraints.",
                ]
            )

    short_preview = prompt_clean[:60] + ("..." if len(prompt_clean) > 60 else "")
    title_vi = f"Bài tự nhập: {short_preview}"
    title_en = f"Custom Problem: {short_preview}"

    return ProblemAnalyzeResponse(
        conceptId=spec.id,
        conceptTitleVi=spec.title_vi,
        conceptTitleEn=spec.title_en,
        difficulty=difficulty,  # type: ignore[arg-type]
        titleVi=title_vi,
        titleEn=title_en,
        promptVi=prompt_clean,
        promptEn=prompt_clean,
        canonicalAnswer=canonical_ans,
        solutionSteps=steps,
        isSymbolic=is_symbolic,
    )
