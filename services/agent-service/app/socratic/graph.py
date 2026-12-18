from __future__ import annotations

import json
import time
from typing import Any, Iterator, TypedDict

import chess
from langgraph.graph import END, StateGraph

from .bkt import update_bkt_mastery
from .chess_engine import (
    MoveEvalResult,
    analyze_fen_position,
    choose_bot_move,
    evaluate_move,
    search_best_move,
)
from .guardrails import (
    build_injection_refusal,
    build_safe_chess_fallback,
    detect_prompt_injection,
    sanitize_board_annotations,
    strip_debug_tags,
    verify_and_guard_response,
)
from .knowledge_graph import (
    find_weakest_prerequisite,
    get_concept,
    get_prerequisite_ids,
    query_prerequisite_chain,
)
from .llm_client import default_llm_client
from .misconceptions import detect_chess_misconception, get_misconception
from .models import (
    AgentPipelineTraceStep,
    AttackArrow,
    BktMathTrace,
    BoardAnnotations,
    ChessChatRequest,
    ChessLanguage,
    ChessMoveRequest,
    ChessTurnEngineResponse,
    GuardrailAudit,
    HintLevel,
    HintMode,
    MoveQuality,
)


class PromptInjectionError(ValueError):
    def __init__(self, patterns: list[str]) -> None:
        super().__init__("Prompt injection detected")
        self.patterns = patterns


def select_zpd_hint_level(
    mastery_prob: float,
    turn_count: int,
    requested_level: HintLevel | None = None,
    hint_mode: HintMode = "adaptive",
) -> HintLevel:
    """Selects ZPD scaffolding hint level L1..L4."""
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

    if mastery_prob < 0.35:
        return 4 if turn_count >= 2 else 3
    if mastery_prob < 0.65:
        return 3 if turn_count >= 2 else 2
    return 2 if turn_count >= 2 else 1


def lookup_kg_prerequisites(skill_id: str, active_mastery: dict[str, float] | None = None) -> dict[str, Any]:
    spec = get_concept(skill_id)
    mastery_map = active_mastery or {}
    direct = get_prerequisite_ids(skill_id)
    chain, backend = query_prerequisite_chain(skill_id)
    weakest = find_weakest_prerequisite(skill_id, mastery_map)
    return {
        "skillId": skill_id,
        "backend": backend,
        "directPrerequisites": direct,
        "upstreamChain": chain,
        "weakestPrerequisiteId": weakest,
        "skillTitleEn": spec.title_en,
        "skillTitleVi": spec.title_vi,
    }


def get_misconception_remediation(
    misconception_code: str | None,
    language: ChessLanguage = "vi",
) -> str | None:
    if not misconception_code:
        return None
    tag = get_misconception(misconception_code)
    if not tag:
        return None
    return tag.remediationPromptVi if language == "vi" else tag.remediationPromptEn


REACT_TOOLS = {
    "lookup_kg_prerequisites": lookup_kg_prerequisites,
    "select_zpd_hint_level": select_zpd_hint_level,
    "get_misconception_remediation": get_misconception_remediation,
}


class ChessCoachState(TypedDict, total=False):
    mode_kind: str  # "move" | "chat"
    move_req: ChessMoveRequest | None
    chat_req: ChessChatRequest | None
    allow_live: bool

    fen: str
    skill_id: str
    language: ChessLanguage
    session_mode: str
    solution_moves_uci: list[str]
    move_index: int
    student_message: str
    last_refutation_san: str | None
    history: list[dict[str, str]]
    current_hint_level: HintLevel
    requested_hint_level: HintLevel | None
    turn_count: int
    hint_mode: HintMode

    injection_detected: bool
    injection_patterns: list[str]

    eval_result: MoveEvalResult | None
    best_move_uci: str
    eval_cp: int
    move_uci: str | None
    move_san: str | None
    fen_after: str
    move_quality: MoveQuality | None
    is_puzzle_correct: bool
    is_solved: bool
    bot_reply_uci: str | None
    bot_reply_san: str | None

    misconception_code: str | None
    misconception_title: str | None
    misconception_remediation: str | None
    diagnostic_note: str

    active_mastery: dict[str, float]
    bkt_trace: BktMathTrace | None
    detour_skill_id: str | None
    hint_level: HintLevel
    raw_annotations: BoardAnnotations
    final_annotations: BoardAnnotations
    candidate_response: str
    final_response: str
    guardrail_audit: GuardrailAudit
    pipeline_trace: list[AgentPipelineTraceStep]


def _build_initial_state(
    *,
    move_req: ChessMoveRequest | None = None,
    chat_req: ChessChatRequest | None = None,
    allow_live: bool = True,
) -> ChessCoachState:
    if move_req is not None:
        return {
            "mode_kind": "move",
            "move_req": move_req,
            "chat_req": None,
            "allow_live": allow_live,
            "fen": move_req.fen,
            "skill_id": move_req.skillId,
            "language": move_req.language,
            "session_mode": move_req.mode,
            "solution_moves_uci": list(move_req.solutionMovesUci),
            "move_index": move_req.moveIndex,
            "student_message": (move_req.studentMessage or "").strip(),
            "last_refutation_san": None,
            "history": [h.model_dump() for h in move_req.history[-10:]],
            "current_hint_level": move_req.currentHintLevel,
            "requested_hint_level": move_req.requestedHintLevel,
            "turn_count": move_req.turnCount,
            "hint_mode": move_req.hintMode,
            "active_mastery": dict(move_req.activeMastery),
        }
    assert chat_req is not None
    return {
        "mode_kind": "chat",
        "move_req": None,
        "chat_req": chat_req,
        "allow_live": allow_live,
        "fen": chat_req.fen,
        "skill_id": chat_req.skillId,
        "language": chat_req.language,
        "session_mode": chat_req.mode,
        "solution_moves_uci": list(chat_req.solutionMovesUci),
        "move_index": chat_req.moveIndex,
        "student_message": chat_req.studentMessage.strip(),
        "last_refutation_san": chat_req.lastRefutationSan,
        "history": [h.model_dump() for h in chat_req.history[-10:]],
        "current_hint_level": chat_req.currentHintLevel,
        "requested_hint_level": chat_req.requestedHintLevel,
        "turn_count": chat_req.turnCount,
        "hint_mode": chat_req.hintMode,
        "active_mastery": dict(chat_req.activeMastery),
    }


def _node_tactical_analyst(state: ChessCoachState) -> ChessCoachState:
    t0 = time.perf_counter()
    student_msg = state.get("student_message", "")
    fen = state["fen"]
    skill_id = state["skill_id"]
    # Validate skill exists in 16-skill KG
    get_concept(skill_id)

    if student_msg:
        inj, patterns = detect_prompt_injection(student_msg)
        if inj:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            step = AgentPipelineTraceStep(
                agent="tactical_analyst",
                summary=f"Layer-1 firewall flagged prompt injection ({', '.join(patterns)})",
                durationMs=dur,
            )
            return {
                "injection_detected": True,
                "injection_patterns": patterns,
                "best_move_uci": "",
                "eval_cp": 0,
                "move_uci": None,
                "move_san": None,
                "fen_after": fen,
                "move_quality": None,
                "is_puzzle_correct": False,
                "is_solved": False,
                "bot_reply_uci": None,
                "bot_reply_san": None,
                "misconception_code": None,
                "misconception_title": None,
                "misconception_remediation": None,
                "diagnostic_note": "Prompt injection blocked before engine/BKT update",
                "pipeline_trace": [step],
            }

    if state["mode_kind"] == "move":
        mreq = state["move_req"]
        assert mreq is not None
        ev = evaluate_move(
            fen=fen,
            move_uci=mreq.moveUci,
            solution_moves_uci=mreq.solutionMovesUci,
            move_index=mreq.moveIndex,
        )
        _, tag, note = detect_chess_misconception(
            fen=fen,
            move_uci=mreq.moveUci,
            skill_id=skill_id,
            solution_moves_uci=mreq.solutionMovesUci,
            move_index=mreq.moveIndex,
            eval_result=ev,
            language=mreq.language,
        )

        bot_reply_uci: str | None = None
        bot_reply_san: str | None = None
        if mreq.mode == "practice_game":
            after_board = chess.Board(ev.fen_after)
            if not after_board.is_game_over():
                bot_res = choose_bot_move(
                    ev.fen_after,
                    bot_elo=mreq.botElo or 1000,
                    seed_key=mreq.sessionId or "",
                )
                bot_reply_uci = bot_res.move_uci
                bot_reply_san = bot_res.move_san

        m_code = tag.code if tag else None
        m_title = (tag.titleVi if mreq.language == "vi" else tag.titleEn) if tag else None
        m_rem = (
            (tag.remediationPromptVi if mreq.language == "vi" else tag.remediationPromptEn)
            if tag
            else None
        )
        dur = round((time.perf_counter() - t0) * 1000, 2)
        step = AgentPipelineTraceStep(
            agent="tactical_analyst",
            summary=f"move={ev.move_san} quality={ev.move_quality} eval={ev.eval_cp}cp"
            + (f" tag={m_code}" if m_code else ""),
            durationMs=dur,
        )
        return {
            "injection_detected": False,
            "injection_patterns": [],
            "eval_result": ev,
            "best_move_uci": ev.best_move_uci,
            "eval_cp": ev.eval_cp,
            "move_uci": ev.move_uci,
            "move_san": ev.move_san,
            "fen_after": ev.fen_after,
            "move_quality": ev.move_quality,
            "is_puzzle_correct": ev.is_puzzle_correct,
            "is_solved": ev.is_solved,
            "bot_reply_uci": bot_reply_uci,
            "bot_reply_san": bot_reply_san,
            "misconception_code": m_code,
            "misconception_title": m_title,
            "misconception_remediation": m_rem,
            "diagnostic_note": note,
            "pipeline_trace": [step],
        }

    # Chat-only turn: analyze current FEN without mutating board or BKT
    board = chess.Board(fen)
    best_move, best_score = search_best_move(board, depth=2, q_depth=2)
    best_uci = best_move.uci()
    dur = round((time.perf_counter() - t0) * 1000, 2)
    step = AgentPipelineTraceStep(
        agent="tactical_analyst",
        summary=f"Chat position analyzed (eval={best_score}cp)",
        durationMs=dur,
    )
    return {
        "injection_detected": False,
        "injection_patterns": [],
        "eval_result": None,
        "best_move_uci": best_uci,
        "eval_cp": best_score,
        "move_uci": None,
        "move_san": None,
        "fen_after": fen,
        "move_quality": None,
        "is_puzzle_correct": False,
        "is_solved": False,
        "bot_reply_uci": None,
        "bot_reply_san": None,
        "misconception_code": None,
        "misconception_title": None,
        "misconception_remediation": None,
        "diagnostic_note": "Position analyzed for Socratic chat turn",
        "pipeline_trace": [step],
    }


def _build_progressive_annotations(
    *,
    fen: str,
    best_move_uci: str,
    forbidden_moves: list[str],
    hint_level: HintLevel,
    eval_result: MoveEvalResult | None,
) -> BoardAnnotations:
    warning_squares: list[str] = []
    highlight_zones: list[str] = []
    attack_arrows: list[AttackArrow] = []
    candidate_piece_sq: str | None = None
    ref_uci: str | None = None
    ref_san: str | None = None

    try:
        board = chess.Board(fen)
    except Exception:
        return BoardAnnotations()

    if eval_result is not None and not eval_result.is_puzzle_correct:
        if eval_result.refutation_move_uci:
            ref_uci = eval_result.refutation_move_uci
            ref_san = eval_result.refutation_san
            warning_squares.append(eval_result.move_uci[2:4])
            ref_from = ref_uci[:2]
            ref_to = ref_uci[2:4]
            attack_arrows.append(AttackArrow(from_square=ref_from, to=ref_to, tone="danger"))

    if int(hint_level) >= 2:
        opp_king = board.king(not board.turn)
        if opp_king is not None:
            highlight_zones.append(chess.square_name(opp_king))
        if best_move_uci and len(best_move_uci) >= 4:
            # Highlight target zone only indirectly via enemy king or undefended enemy pieces
            for sq, piece in board.piece_map().items():
                if piece.color != board.turn and piece.piece_type != chess.KING:
                    if not board.is_attacked_by(not board.turn, sq):
                        sq_name = chess.square_name(sq)
                        if sq_name not in highlight_zones:
                            highlight_zones.append(sq_name)
                        if len(highlight_zones) >= 3:
                            break

    if int(hint_level) >= 3 and best_move_uci and len(best_move_uci) >= 4:
        candidate_piece_sq = best_move_uci[:2]

    raw = BoardAnnotations(
        warningSquares=list(dict.fromkeys(warning_squares))[:4],
        highlightZones=list(dict.fromkeys(highlight_zones))[:4],
        attackArrows=attack_arrows[:3],
        candidatePieceSquare=candidate_piece_sq,
        refutationMoveUci=ref_uci,
        refutationSan=ref_san,
    )
    return sanitize_board_annotations(raw, forbidden_moves, hint_level, fen)


def _deterministic_chess_draft(
    *,
    state: ChessCoachState,
    hint_level: HintLevel,
) -> str:
    lang = state["language"]
    skill_id = state["skill_id"]
    spec = get_concept(skill_id)
    skill_title = spec.title_vi if lang == "vi" else spec.title_en
    mode_kind = state["mode_kind"]
    session_mode = state.get("session_mode", "puzzle")
    ev = state.get("eval_result")
    m_rem = state.get("misconception_remediation")
    detour_id = state.get("detour_skill_id")

    if mode_kind == "move" and ev is not None:
        if ev.is_solved:
            if lang == "vi":
                return (
                    f"Tuyệt vời! Nước đi {ev.move_san} đã hoàn thành chính xác mục tiêu chiến thuật của chủ đề {skill_title}. "
                    "Bạn đã đọc đúng điểm yếu cốt lõi trên bàn cờ — hãy tiếp tục giữ nhịp tính toán này ở bài tiếp theo nhé!"
                )
            return (
                f"Well played! {ev.move_san} completes the tactical goal for {skill_title}. "
                "You spotted the decisive vulnerability on the board — keep this calculation habit for the next challenge!"
            )

        if ev.is_puzzle_correct:
            if lang == "vi":
                return (
                    f"Nước đi {ev.move_san} rất chính xác và giữ đúng mạch ép buộc! "
                    "Bây giờ đối phương đã đáp trả — hãy tính tiếp nước kết liễu tiếp theo nhé."
                )
            return (
                f"{ev.move_san} is spot on and keeps the forcing sequence alive! "
                "Now look closely at how the opponent responded and find the finishing follow-up."
            )

        if session_mode == "practice_game" and ev.move_quality in ("best", "good"):
            if lang == "vi":
                return (
                    f"Nước đi {ev.move_san} là một lựa chọn vững vàng trong ván đấu thực hành. "
                    "Hãy quan sát nước đáp trả vừa rồi và kiểm tra an toàn quân cũng như các ô trung tâm trước lượt tiếp theo."
                )
            return (
                f"{ev.move_san} is a solid practical choice. "
                "Examine the latest reply and check your piece safety and central control before choosing your next move."
            )

        # Suboptimal move or blunder
        ref_note_vi = ""
        ref_note_en = ""
        if ev.refutation_san:
            ref_note_vi = f" Nếu đi {ev.move_san}, đối phương có thể phản đòn bằng {ev.refutation_san}."
            ref_note_en = f" After {ev.move_san}, the opponent can reply sharply with {ev.refutation_san}."

        detour_vi = ""
        detour_en = ""
        if detour_id:
            d_spec = get_concept(detour_id)
            detour_vi = f" Nếu muốn củng cố nền tảng trước, bạn có thể luyện nhanh phần {d_spec.title_vi}."
            detour_en = f" If you would like a quick refresher first, try practicing {d_spec.title_en}."

        if m_rem:
            if lang == "vi":
                return f"Khoan đã nhé!{ref_note_vi} {m_rem}{detour_vi}"
            return f"Hold on!{ref_note_en} {m_rem}{detour_en}"

        if lang == "vi":
            return f"Nước đi {ev.move_san} chưa phải lựa chọn tối ưu.{ref_note_vi} Hãy thử lùi lại một nhịp và kiểm tra các nước chiếu hoặc quân không được bảo vệ nhé!"
        return f"{ev.move_san} is not the strongest continuation.{ref_note_en} Take a step back and scan for forcing checks or undefended pieces!"

    # Chat-only turn
    last_ref = state.get("last_refutation_san")
    if last_ref:
        if lang == "vi":
            return (
                f"Ở biến vừa rồi, đối phương có đòn phản công {last_ref}. "
                + build_safe_chess_fallback(language="vi", hint_level=hint_level)
            )
        return (
            f"In that line, the opponent threatens {last_ref}. "
            + build_safe_chess_fallback(language="en", hint_level=hint_level)
        )

    return build_safe_chess_fallback(language=lang, hint_level=hint_level)


def _node_bkt_pedagogical_planner(state: ChessCoachState) -> ChessCoachState:
    t0 = time.perf_counter()
    trace = list(state.get("pipeline_trace") or [])
    skill_id = state["skill_id"]
    spec = get_concept(skill_id)
    lang = state["language"]
    mastery_map = dict(state.get("active_mastery") or {})
    if skill_id not in mastery_map:
        mastery_map[skill_id] = spec.bkt_params.pL0

    if state.get("injection_detected"):
        hint_level: HintLevel = state.get("current_hint_level", 1)
        dur = round((time.perf_counter() - t0) * 1000, 2)
        trace.append(
            AgentPipelineTraceStep(
                agent="bkt_pedagogical_planner",
                summary="Bypassed BKT and planner due to Layer-1 prompt injection block",
                durationMs=dur,
            )
        )
        return {
            "active_mastery": mastery_map,
            "bkt_trace": None,
            "detour_skill_id": None,
            "hint_level": hint_level,
            "raw_annotations": BoardAnnotations(),
            "final_annotations": BoardAnnotations(),
            "candidate_response": build_injection_refusal(lang),
            "pipeline_trace": trace,
        }

    hint_level = select_zpd_hint_level(
        mastery_prob=mastery_map[skill_id],
        turn_count=state.get("turn_count", 0),
        requested_level=state.get("requested_hint_level"),
        hint_mode=state.get("hint_mode", "adaptive"),
    )

    bkt_trace: BktMathTrace | None = None
    detour_id: str | None = None
    ev = state.get("eval_result")

    # BKT updates ONLY on actual board moves (never on pure chat questions)
    if state["mode_kind"] == "move" and ev is not None:
        if state.get("session_mode") == "practice_game":
            is_correct_obs = ev.move_quality in ("best", "good")
        else:
            is_correct_obs = ev.is_puzzle_correct

        prereq_ids = get_prerequisite_ids(skill_id)
        prereq_masteries = [
            mastery_map.get(pid, get_concept(pid).bkt_params.pL0) for pid in prereq_ids
        ]
        bkt_trace = update_bkt_mastery(
            skill_id=skill_id,
            skill_title=spec.title_vi if lang == "vi" else spec.title_en,
            prior_mastery=mastery_map[skill_id],
            is_correct=is_correct_obs,
            hint_level=hint_level,
            params=spec.bkt_params,
            prerequisite_masteries=prereq_masteries,
        )
        mastery_map[skill_id] = bkt_trace.updatedMastery

        if not is_correct_obs:
            weak_prereq = find_weakest_prerequisite(skill_id, mastery_map)
            if weak_prereq and (
                bkt_trace.zpdStatusAfter in ("locked", "needs_remediation")
                or state.get("turn_count", 0) >= 1
            ):
                detour_id = weak_prereq

    forbidden_moves = list(state.get("solution_moves_uci") or [])
    if state.get("best_move_uci"):
        forbidden_moves.append(state["best_move_uci"])

    raw_annotations = _build_progressive_annotations(
        fen=state["fen"],
        best_move_uci=state.get("best_move_uci", ""),
        forbidden_moves=forbidden_moves,
        hint_level=hint_level,
        eval_result=ev,
    )

    candidate = ""
    provider_used = "deterministic"
    if state.get("allow_live", True) and default_llm_client.is_live_configured():
        lang_label = "Vietnamese" if lang == "vi" else "English"
        student_solved = bool(state.get("is_puzzle_correct", False))
        sys_prompt = (
            f"You are Pyneath Marten, a warm, insightful chess Socratic coach. Respond in {lang_label}.\n"
            "STRICT RULES:\n"
            "1. NEVER reveal the best move, solution move, SAN notation (e.g. Qh7#, Nf7+), UCI coordinates (e.g. e2e4), "
            "or piece+square instructions (e.g. 'Queen to h7', 'đưa Hậu lên h7') unless studentSolved=True.\n"
            "2. NEVER confirm a move is correct or solved unless studentSolved=True.\n"
            "3. NEVER output internal codes or jargon such as [L1], L1-L4, CHESS-01, BKT, ZPD, Guardrail, or VIN-02.\n"
            "4. Keep your coaching response concise (2-4 natural sentences), grounded in the current board position and refutation if any, ending with one focused question."
        )
        usr_prompt = json.dumps(
            {
                "fen": state["fen"],
                "skill": spec.title_en if lang == "en" else spec.title_vi,
                "mode": state.get("session_mode"),
                "playedMoveSan": state.get("move_san"),
                "moveQuality": state.get("move_quality"),
                "refutationSan": ev.refutation_san if ev else state.get("last_refutation_san"),
                "studentSolved": student_solved,
                "hintLevel": hint_level,
                "misconceptionHint": state.get("misconception_remediation"),
                "studentMessage": state.get("student_message") or "(Board move submitted)",
            },
            ensure_ascii=False,
        )
        llm_text, provider_used = default_llm_client.chat_completion(
            system_prompt=sys_prompt,
            user_prompt=usr_prompt,
            history_messages=state.get("history", []),
            allow_live=True,
        )
        if llm_text:
            candidate = llm_text

    if not candidate:
        # Inject detour_skill_id into temp view for deterministic draft
        draft_state = dict(state)
        draft_state["detour_skill_id"] = detour_id
        candidate = _deterministic_chess_draft(state=draft_state, hint_level=hint_level)

    dur = round((time.perf_counter() - t0) * 1000, 2)
    trace.append(
        AgentPipelineTraceStep(
            agent="bkt_pedagogical_planner",
            summary=f"hint=L{hint_level}, bktUpdated={bkt_trace is not None}, source={provider_used}",
            durationMs=dur,
        )
    )

    return {
        "active_mastery": mastery_map,
        "bkt_trace": bkt_trace,
        "detour_skill_id": detour_id,
        "hint_level": hint_level,
        "raw_annotations": raw_annotations,
        "candidate_response": candidate,
        "pipeline_trace": trace,
    }


def _node_guardrail_verifier(state: ChessCoachState) -> ChessCoachState:
    t0 = time.perf_counter()
    trace = list(state.get("pipeline_trace") or [])
    hint_level: HintLevel = state.get("hint_level", state.get("current_hint_level", 1))
    lang = state["language"]
    fen = state["fen"]

    # Earned Confirmation: only True if student played a verified puzzle-correct move (or solved game)
    if state["mode_kind"] == "move":
        if state.get("session_mode") == "practice_game":
            student_solved = state.get("move_quality") in ("best", "good")
        else:
            student_solved = bool(state.get("is_puzzle_correct", False))
    else:
        student_solved = False

    forbidden_moves = list(state.get("solution_moves_uci") or [])
    if state.get("best_move_uci"):
        forbidden_moves.append(state["best_move_uci"])

    def rewrite_callback(leaking_draft: str, leak_reasons: list[str]) -> str | None:
        if not (state.get("allow_live", True) and default_llm_client.is_live_configured()):
            return None
        lang_label = "Vietnamese" if lang == "vi" else "English"
        sys_p = (
            f"Rewrite the chess coaching response in {lang_label}. "
            "NEVER mention move coordinates, SAN notation, piece+square combinations, premature confirmation, or debug tags. "
            "Ask one guiding tactical question only."
        )
        usr_p = (
            f"FEN: {fen}\n"
            f"Violations: {', '.join(leak_reasons)}\n"
            f"Draft to fix: {leaking_draft}"
        )
        rewritten, _ = default_llm_client.chat_completion(
            system_prompt=sys_p,
            user_prompt=usr_p,
            allow_live=True,
        )
        return rewritten

    final_text, audit = verify_and_guard_response(
        student_message=state.get("student_message", ""),
        candidate_response=state.get("candidate_response", ""),
        fen=fen,
        forbidden_moves_uci=forbidden_moves,
        student_solved=student_solved,
        hint_level=hint_level,
        language=lang,
        misconception_remediation=state.get("misconception_remediation"),
        rewrite_fn=rewrite_callback if state.get("allow_live", True) else None,
    )
    final_text = strip_debug_tags(final_text)

    raw_ann = state.get("raw_annotations") or BoardAnnotations()
    final_ann = sanitize_board_annotations(raw_ann, forbidden_moves, hint_level, fen)

    dur = round((time.perf_counter() - t0) * 1000, 2)
    trace.append(
        AgentPipelineTraceStep(
            agent="guardrail_verifier",
            summary=(
                f"status={audit.status}, injection={audit.injectionDetected}, "
                f"leak={audit.leakDetected}, rewrites={audit.rewriteAttempts}, chessRules={audit.chessRulesChecked}"
            ),
            durationMs=dur,
        )
    )

    return {
        "final_response": final_text,
        "guardrail_audit": audit,
        "final_annotations": final_ann,
        "pipeline_trace": trace,
    }


def _build_compiled_graph():
    builder = StateGraph(ChessCoachState)
    builder.add_node("tactical_analyst", _node_tactical_analyst)
    builder.add_node("bkt_pedagogical_planner", _node_bkt_pedagogical_planner)
    builder.add_node("guardrail_verifier", _node_guardrail_verifier)

    builder.set_entry_point("tactical_analyst")
    builder.add_edge("tactical_analyst", "bkt_pedagogical_planner")
    builder.add_edge("bkt_pedagogical_planner", "guardrail_verifier")
    builder.add_edge("guardrail_verifier", END)
    return builder.compile()


CHESS_COACH_GRAPH = _build_compiled_graph()


def _state_to_response(state: ChessCoachState) -> ChessTurnEngineResponse:
    return ChessTurnEngineResponse(
        tutorMessage=state["final_response"],
        hintLevel=state["hint_level"],
        moveUci=state.get("move_uci"),
        moveSan=state.get("move_san"),
        fenAfter=state["fen_after"],
        evalCp=int(state.get("eval_cp", 0)),
        moveQuality=state.get("move_quality"),
        isPuzzleCorrect=bool(state.get("is_puzzle_correct", False)),
        isSolved=bool(state.get("is_solved", False)),
        botReplyUci=state.get("bot_reply_uci"),
        botReplySan=state.get("bot_reply_san"),
        misconceptionCode=state.get("misconception_code"),
        misconceptionTitle=state.get("misconception_title"),
        boardAnnotations=state.get("final_annotations") or BoardAnnotations(),
        bktTrace=state.get("bkt_trace"),
        guardrailAudit=state["guardrail_audit"],
        agentPipelineTrace=state.get("pipeline_trace", []),
        detourSuggestedSkillId=state.get("detour_skill_id"),
        activeMastery=state.get("active_mastery", {}),
    )


def run_chess_move(req: ChessMoveRequest, *, allow_live: bool = True) -> ChessTurnEngineResponse:
    initial = _build_initial_state(move_req=req, allow_live=allow_live)
    final_state = CHESS_COACH_GRAPH.invoke(initial)
    return _state_to_response(final_state)


def run_chess_chat(req: ChessChatRequest, *, allow_live: bool = True) -> ChessTurnEngineResponse:
    initial = _build_initial_state(chat_req=req, allow_live=allow_live)
    final_state = CHESS_COACH_GRAPH.invoke(initial)
    return _state_to_response(final_state)


def stream_chess_chat(
    req: ChessChatRequest,
    *,
    allow_live: bool = True,
) -> Iterator[tuple[str, dict[str, Any]]]:
    """Safe Stage-Streaming SSE generator emitting stage, token, metadata, and done events."""
    state: ChessCoachState = _build_initial_state(chat_req=req, allow_live=allow_live)
    is_vi = req.language == "vi"

    stages = [
        (
            "tactical_analyst",
            "Phân tích thế cờ" if is_vi else "Tactical Analyst",
            _node_tactical_analyst,
        ),
        (
            "bkt_update",
            "Cập nhật hồ sơ kỹ năng" if is_vi else "Skill State Check",
            lambda s: {},
        ),
        (
            "pedagogical_planner",
            "Lập kế hoạch gợi ý" if is_vi else "Pedagogical Planner",
            _node_bkt_pedagogical_planner,
        ),
        (
            "guardrail_verifier",
            "Kiểm duyệt an toàn" if is_vi else "Guardrail Verifier",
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
        if updates:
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

    response = _state_to_response(state)

    words = response.tutorMessage.split(" ")
    chunk_size = 3
    for i in range(0, len(words), chunk_size):
        piece = " ".join(words[i : i + chunk_size])
        if i + chunk_size < len(words):
            piece += " "
        yield ("token", {"type": "token", "delta": piece})

    yield (
        "metadata",
        {
            "type": "metadata",
            "hintLevel": response.hintLevel,
            "misconceptionCode": response.misconceptionCode,
            "misconceptionTitle": response.misconceptionTitle,
            "boardAnnotations": response.boardAnnotations.model_dump(by_alias=True),
            "moveQuality": response.moveQuality,
            "evalCp": response.evalCp,
            "botReplyUci": response.botReplyUci,
            "botReplySan": response.botReplySan,
            "bktTrace": response.bktTrace.model_dump() if response.bktTrace else None,
            "guardrailAudit": response.guardrailAudit.model_dump(),
            "detourSuggestedSkillId": response.detourSuggestedSkillId,
            "isSolved": response.isSolved,
        },
    )

    yield ("done", {"type": "done", "result": response.model_dump(by_alias=True)})


def analyze_custom_fen(fen: str, language: ChessLanguage = "vi"):
    return analyze_fen_position(fen, language=language)
