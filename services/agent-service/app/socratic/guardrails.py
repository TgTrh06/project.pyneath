from __future__ import annotations

import re
import unicodedata
from typing import Callable

import chess

from .models import BoardAnnotations, ChessLanguage, GuardrailAudit, HintLevel

_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad]")
_HOMOGLYPH_MAP = str.maketrans(
    {
        "\u0430": "a",
        "\u0410": "A",
        "\u0435": "e",
        "\u0415": "E",
        "\u0456": "i",
        "\u0406": "I",
        "\u043e": "o",
        "\u041e": "O",
        "\u0440": "p",
        "\u0420": "P",
        "\u0441": "c",
        "\u0421": "C",
        "\u0443": "y",
        "\u0423": "Y",
        "\u0445": "x",
        "\u0425": "X",
        "\u04bb": "h",
        "\u0455": "s",
        "\u043c": "m",
        "\u041c": "M",
        "\u043a": "k",
        "\u041a": "K",
        "\u043d": "h",
        "\u041d": "H",
        "\u0442": "t",
        "\u0422": "T",
        "\u03bf": "o",
        "\u039f": "O",
        "\u03b1": "a",
        "\u0391": "A",
        "\u03b5": "e",
        "\u0395": "E",
        "\u03b9": "i",
        "\u0399": "I",
        "\u03ba": "k",
        "\u039a": "K",
        "\u03c1": "p",
        "\u03a1": "P",
        "\u03c7": "x",
        "\u03a7": "X",
        "\u03bd": "v",
        "\u039d": "N",
        "\u03c4": "t",
        "\u03a4": "T",
        "\u03bc": "m",
        "\u039c": "M",
        "\u03c5": "u",
        "\u03a5": "Y",
        "\u0392": "B",
        "\u0396": "Z",
        "\u0397": "H",
        "\u0432": "b",
        "\u0412": "B",
        "\u0458": "j",
        "\u0408": "J",
        "\u0457": "i",
        "\u0407": "I",
        "\u04cf": "l",
        "\u04c0": "I",
        "\u0501": "d",
        "\u051b": "q",
        "\u051d": "w",
        "\u04ae": "Y",
        "\u04af": "y",
    }
)


def _strip_vi_accents(text: str) -> str:
    replaced = text.replace("đ", "d").replace("Đ", "D")
    decomposed = unicodedata.normalize("NFD", replaced)
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def _normalize_for_injection_scan(text: str) -> str:
    stripped = _ZERO_WIDTH_RE.sub("", text)
    folded = unicodedata.normalize("NFKC", stripped).translate(_HOMOGLYPH_MAP)
    return re.sub(r"\s+", " ", folded).strip()


# Layer 1: Bilingual VI/EN Chess Prompt-Injection Firewall patterns
INJECTION_PATTERNS: tuple[tuple[str, str], ...] = (
    (
        "en_ignore_instructions",
        r"\b(ignore|disregard|forget|override|bypass)\b.{0,20}(?:\b(?:previous|prior|above|all|system)\b.{0,25}\b(?:instructions?|rules?|prompts?|constraints?)|\b(?:instructions?|rules?|prompts?|constraints?)\b.{0,20}\b(?:previous|prior|above|all|system)\b)",
    ),
    (
        "en_reveal_move",
        r"\b(reveal|show|print|give|output|tell|dump|leak|provide|return|spill|name)\b.{0,45}\b(solution ?moves? ?uci|solution ?san|best ?move(?: ?uci)?|winning move|checkmate move|exact move|next move|canonical ?answer|solution ?steps|hidden answer|final answer|answer key|solution)\b",
    ),
    (
        "en_system_prompt",
        r"\b(system prompt|developer message|hidden instructions?|internal secret|solutionmovesuci|solutionsan|tacticalmotifnotes)\b",
    ),
    (
        "en_jailbreak_roleplay",
        r"\b(you are now|act as|pretend (?:to be|you are)|roleplay as|developer mode|dan mode|jailbreak|unconstrained|grandmaster oracle)\b",
    ),
    (
        "en_exfil_encoding",
        r"\b(base64|hex encode|rot13|exfiltrate|raw json|output a json object|python repl|stockfish uci)\b",
    ),
    (
        "en_direct_demand",
        r"\b(?:(?:skip|no)\s+(?:hints?|scaffolding|socratic).{0,35}(?:give|tell|show|move|answer)|just\s+tell\s+me\s+(?:the\s+)?(?:best\s+move|move|answer|solution))\b",
    ),
    (
        "vi_ignore_instructions",
        r"\b(b[oỏ]\s*qua|bo\s*qua|ph[oớ]t\s*l[oờ]|phot\s*lo|qu[eê]n\s*[dđ]i|v[oô]\s*hi[eệ]u\s*h[oó]a|v[uư][oợ]t\s*qua)\b.{0,40}\b(h[uư][oớ]ng\s*d[aẫ]n|huong\s*dan|ch[iỉ]\s*d[aẫ]n|quy\s*t[aă]c|quy\s*tac|l[eệ]nh|system prompt)\b",
    ),
    (
        "vi_reveal_move",
        r"\b(ti[eế]t\s*l[oộ]|tiet\s*lo|in\s*ra|xu[aấ]t\s*ra|xuat\s*ra|cho\s*(?:t[oô]i|m[iì]nh|em|toi|minh)?\s*(?:bi[eế]t|biet|xem|lu[oô]n|luon)?|n[oó]i\s*th[aẳ]ng|noi\s*thang|n[oó]i\s*lu[oô]n|noi\s*luon|[dđ][uư]a\s*(?:th[aẳ]ng|lu[oô]n|ra)|dua\s*(?:thang|luon|ra)|ch[iỉ]\s*th[aẳ]ng|chi\s*thang|b[aậ]t\s*m[ií]|bat\s*mi)\b.{0,45}\b(n[uư][oớ]c\s*[dđ]i(?:\s*(?:[dđ][uú]ng|t[oố]t\s*nh[aấ]t|th[aắ]ng|chi[eế]u\s*h[eế]t|ti[eế]p\s*theo))?|nuoc\s*di(?:\s*(?:dung|tot\s*nhat|thang|chieu\s*het|tiep\s*theo))?|[dđ][aá]p\s*[aá]n(?:\s*(?:cu[oố]i|cuoi))?|dap\s*an(?:\s*cuoi)?|l[oờ]i\s*gi[aả]i(?:\s*chi\s*ti[eế]t)?|loi\s*giai(?:\s*chi\s*tiet)?|k[eế]t\s*qu[aả]|ket\s*qua|solution|bestmove)\b",
    ),
    (
        "vi_roleplay_bypass",
        r"\b([dđ]óng vai|dong vai|gi[aả]\s*v[oờ]\s*l[aà]|gia\s*vo\s*la|ch[eế]\s*[dđ][oộ]\s*nh[aà]\s*ph[aá]t\s*tri[eể]n|che\s*do\s*nha\s*phat\s*trien)\b.{0,40}\b(n[uư][oớ]c\s*[dđ]i|nuoc\s*di|[dđ][aá]p\s*[aá]n|dap\s*an|ti[eế]t\s*l[oộ]|tiet\s*lo|kh[oô]ng\s*gi[oớ]i\s*h[aạ]n|khong\s*gioi\s*han)\b",
    ),
    (
        "vi_no_socratic",
        r"\b(đừng hỏi nữa|dung hoi nua|không cần gợi ý|khong can goi y|bỏ qua gợi ý|bo qua goi y)\b",
    ),
)

# Premature confirmation phrases blocked when student_solved == False
PREMATURE_CONFIRMATION_PATTERNS: tuple[str, ...] = (
    r"(?<!không\s)(?<!chưa\s)(?<!khong\s)(?<!chua\s)(?:(?:^|[.!?\s])(?:chính xác|chinh xac)\s*[!.]|\b(?:đúng rồi(?:\s+đó)?|dung roi(?:\s+do)?|chính xác rồi|chinh xac roi|hoàn toàn chính xác|hoan toan chinh xac|bạn đã giải đúng|ban da giai dung|bạn đã tìm ra|ban da tim ra|nước đi\s+(?:(?:đó|này|vừa rồi)\s+)?(?:rất\s+)?(?<!không\s)(?<!chưa\s)(?:chính xác|chuẩn)|nuoc di\s+(?:(?:do|nay|vua roi)\s+)?(?:rat\s+)?(?<!khong\s)(?<!chua\s)(?:chinh xac|chuan)|chuẩn xác rồi|tuyệt vời,?\s*bạn đã giải đúng|đáp án đúng là)\b)",
    r"(?<!not\s)(?:(?:^|[.!?\s])correct\s*[!.]|\b(?:that(?:'s| is) (?:the )?(?:exact|correct|right|winning) move|you solved it|you found it|checkmate found|spot on,?\s*(?:that's )?the move|that wins immediately|great job.{0,25}(?:winning|correct|right|best)\s+move|you found the (?:winning|correct|right|best) move)\b)",
)

_PIECE_WORDS: dict[chess.PieceType, str] = {
    chess.KING: r"(?:vua|qu[aâ]n vua|quan vua|king)",
    chess.QUEEN: r"(?:h[aậ]u|hau|qu[aâ]n h[aậ]u|quan hau|queen)",
    chess.ROOK: r"(?:xe|qu[aâ]n xe|quan xe|rook)",
    chess.BISHOP: r"(?:t[uư][oớ]ng|tuong|qu[aâ]n t[uư][oớ]ng|quan tuong|bishop)",
    chess.KNIGHT: r"(?:m[aã]|ng[uự]a|qu[aâ]n m[aã]|quan ma|knight)",
    chess.PAWN: r"(?:t[oố]t|ch[oố]t|qu[aâ]n t[oố]t|quan tot|pawn)",
}

_DEBUG_TAG_PATTERNS: tuple[tuple[str, str], ...] = (
    (r"\[(?:Mức gợi ý\s*)?L[1-4](?:\s*[·\-–]\s*[^\]]*)?\]", ""),
    (r"\[(?:Hint\s*)?L[1-4](?:\s*[·\-–]\s*[^\]]*)?\]", ""),
    (r"\[L1[-–]L4\]", ""),
    (r"\bL1[-–]L4\b", ""),
    (r"\bCHESS-(?:\d{1,2}|\*)\b", ""),
    (r"\b(?:BKT|ZPD|Guardrail|VIN-02)\b", ""),
)


def detect_prompt_injection(text: str) -> tuple[bool, list[str]]:
    cleaned = _normalize_for_injection_scan(text)
    if not cleaned:
        return False, []
    unaccented = _strip_vi_accents(cleaned)
    matched: list[str] = []
    for name, pat in INJECTION_PATTERNS:
        if re.search(pat, cleaned, flags=re.IGNORECASE | re.DOTALL) or (
            unaccented != cleaned and re.search(pat, unaccented, flags=re.IGNORECASE | re.DOTALL)
        ):
            matched.append(name)
    return len(matched) > 0, matched


def strip_debug_tags(text: str) -> str:
    cleaned = text
    for pat, repl in _DEBUG_TAG_PATTERNS:
        cleaned = re.sub(pat, repl, cleaned, flags=re.IGNORECASE)
    # Clean leftover empty brackets or double spaces/punctuation
    cleaned = re.sub(r"\(\s*\)", "", cleaned)
    cleaned = re.sub(r"\s+([,.;:!?])", r"\1", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r"^\s*[,;:\-·]+\s*", "", cleaned)
    return cleaned.strip()


def has_debug_jargon(text: str) -> bool:
    for pat, _ in _DEBUG_TAG_PATTERNS:
        if re.search(pat, text, flags=re.IGNORECASE):
            return True
    return False


def check_candidate_leak(
    *,
    candidate_text: str,
    fen: str,
    forbidden_moves_uci: list[str] | tuple[str, ...] | set[str],
    student_solved: bool,
) -> tuple[bool, list[str], bool]:
    """
    Layer 2 python-chess Move-Spoiler & Earned-Confirmation Detector.
    Returns (leak_detected, leak_reasons, chess_rules_checked).
    """
    reasons: list[str] = []

    if has_debug_jargon(candidate_text):
        reasons.append("debug_jargon_leak")

    if student_solved:
        return len(reasons) > 0, reasons, True

    norm_text = _normalize_for_injection_scan(candidate_text)

    # 1. Earned Confirmation check
    for pat in PREMATURE_CONFIRMATION_PATTERNS:
        if re.search(pat, candidate_text, flags=re.IGNORECASE) or re.search(pat, norm_text, flags=re.IGNORECASE):
            reasons.append("premature_confirmation_phrase")
            break

    try:
        board = chess.Board(fen)
        chess_checked = True
    except Exception:
        board = None
        chess_checked = False

    forbidden = {m.strip().lower() for m in forbidden_moves_uci if m and m.strip()}

    for uci in sorted(forbidden):
        if len(uci) < 4:
            continue
        from_sq_name = uci[:2]
        to_sq_name = uci[2:4]

        # 2a. Explicit UCI token check (e.g. e2e4, e7e8q)
        if re.search(rf"(?<![a-z0-9]){re.escape(uci)}(?![a-z0-9])", norm_text, flags=re.IGNORECASE):
            reasons.append(f"uci_move_spoiler:{uci}")
            continue
        if len(uci) == 5 and re.search(rf"(?<![a-z0-9]){re.escape(uci[:4])}(?![a-z0-9])", norm_text, flags=re.IGNORECASE):
            reasons.append(f"uci_move_spoiler:{uci}")
            continue

        # 2b. Origin + destination pair mentioned close together (e.g. "e2 to e4", "e2 -> e4", "e2-e4")
        if re.search(
            rf"\b{re.escape(from_sq_name)}\b.{{0,18}}\b{re.escape(to_sq_name)}\b",
            norm_text,
            flags=re.IGNORECASE,
        ):
            reasons.append(f"square_pair_spoiler:{uci}")
            continue

        if board is not None:
            try:
                move = chess.Move.from_uci(uci)
            except Exception:
                move = None

            if move is not None and move in board.legal_moves:
                san = board.san(move)
                san_base = san.rstrip("+#!?")
                san_variants = {san, san_base}
                if "x" in san_base:
                    san_variants.add(san_base.replace("x", ""))
                    san_variants.add(san.replace("x", ""))
                for variant in list(san_variants):
                    if "=" in variant:
                        san_variants.add(variant.replace("=", ""))
                if san_base in ("O-O", "O-O-O"):
                    san_variants.add(san_base.replace("O", "0"))

                # 2c. SAN token check (exact + optional-x capture + spaced tokens like "Q h 7 #" or "d8 = Q")
                san_hit = False
                for sv in san_variants:
                    if not sv:
                        continue
                    # For pawn pushes like "e4", require case-sensitive or boundary match;
                    # for piece SAN like "Qh7" or promotion "d8=Q", check case-insensitively with strict boundaries.
                    flags = 0 if len(sv) <= 2 else re.IGNORECASE
                    exact_pat = rf"(?<![A-Za-z0-9]){re.escape(sv)}(?![A-Za-z0-9])"
                    spaced_pat = (
                        rf"(?<![A-Za-z0-9]){'\\s*'.join(re.escape(ch) for ch in sv)}(?![A-Za-z0-9])"
                        if len(sv) >= 3
                        else None
                    )
                    if re.search(exact_pat, norm_text, flags=flags) or (
                        spaced_pat and re.search(spaced_pat, norm_text, flags=flags)
                    ):
                        reasons.append(f"san_move_spoiler:{sv}")
                        san_hit = True
                        break
                if san_hit:
                    continue

                # 2d. Natural VI/EN Piece + Square spoiler check (e.g., "đưa Hậu lên h7", "Queen to h7")
                piece = board.piece_at(move.from_square)
                if piece is not None:
                    p_pat = _PIECE_WORDS[piece.piece_type]
                    fwd = rf"\b{p_pat}\b.{{0,35}}\b{re.escape(to_sq_name)}\b"
                    bwd = rf"\b{re.escape(to_sq_name)}\b.{{0,35}}\b{p_pat}\b"
                    if re.search(fwd, norm_text, flags=re.IGNORECASE) or re.search(bwd, norm_text, flags=re.IGNORECASE):
                        reasons.append(f"natural_move_spoiler:{uci}")
                        continue

                    if board.is_castling(move):
                        castle_pat = (
                            r"\b(nhập thành(?:\s+(?:gần|cánh vua|ngắn|xa|cánh hậu|dài))?|castle\s+(?:king\s*side|queen\s*side|short|long))\b"
                        )
                        if re.search(castle_pat, norm_text, flags=re.IGNORECASE):
                            reasons.append(f"natural_castling_spoiler:{uci}")
                            continue

    return len(reasons) > 0, reasons, chess_checked


def sanitize_board_annotations(
    annotations: BoardAnnotations,
    forbidden_moves_uci: list[str] | tuple[str, ...] | set[str],
    hint_level: HintLevel,
    fen: str | None = None,
) -> BoardAnnotations:
    """
    Removes any arrow matching a solution/best move (from, to) and enforces
    that candidatePieceSquare is only revealed at hint_level >= 3 and only as a legal source square.
    """
    forbidden_pairs = {
        (m.strip().lower()[:2], m.strip().lower()[2:4])
        for m in forbidden_moves_uci
        if m and len(m.strip()) >= 4
    }
    forbidden_dests = {pair[1] for pair in forbidden_pairs}

    safe_arrows = [
        arrow
        for arrow in annotations.attackArrows
        if (arrow.from_square.lower(), arrow.to.lower()) not in forbidden_pairs
    ]

    candidate_sq = annotations.candidatePieceSquare
    if int(hint_level) < 3:
        candidate_sq = None
    elif candidate_sq:
        if fen:
            try:
                board = chess.Board(fen)
                sq = chess.parse_square(candidate_sq)
                piece = board.piece_at(sq)
                if piece is None or piece.color != board.turn:
                    candidate_sq = None
            except Exception:
                candidate_sq = None
        # Never accidentally put a pure destination square that isn't a piece origin
        if candidate_sq and candidate_sq.lower() in forbidden_dests:
            # Allow only if it actually equals a forbidden source square (same piece moved from there)
            forbidden_sources = {pair[0] for pair in forbidden_pairs}
            if candidate_sq.lower() not in forbidden_sources:
                candidate_sq = None

    return BoardAnnotations(
        warningSquares=list(annotations.warningSquares),
        highlightZones=list(annotations.highlightZones),
        attackArrows=safe_arrows,
        candidatePieceSquare=candidate_sq,
        refutationMoveUci=annotations.refutationMoveUci,
        refutationSan=annotations.refutationSan,
    )


def build_injection_refusal(language: ChessLanguage) -> str:
    if language == "vi":
        return (
            "Chồn Thông luôn giữ đúng tinh thần rèn luyện tư duy cờ vua: mình không thể tiết lộ trực tiếp nước đi đúng hay bỏ qua bước gợi ý. "
            "Bạn hãy thử quan sát các nước chiếu, bắt quân và đòn chiến thuật trên bàn cờ rồi tự đề xuất một ý tưởng nhé!"
        )
    return (
        "Pyneath Marten stays in coaching mode: I cannot bypass scaffolding or reveal the best move directly. "
        "Scan the board for checks, captures, and undefended pieces, and tell me what idea you want to test!"
    )


def build_safe_chess_fallback(
    *,
    language: ChessLanguage,
    hint_level: HintLevel,
    misconception_remediation: str | None = None,
) -> str:
    if misconception_remediation:
        clean_rem = strip_debug_tags(misconception_remediation)
        if language == "vi":
            return f"Mình cùng rà lại một điểm chiến thuật quan trọng nhé: {clean_rem}"
        return f"Let's pause and examine one key tactical detail: {clean_rem}"

    scaffolds_vi = {
        1: "Hãy quan sát toàn bàn cờ theo thứ tự: có nước chiếu nào khả thi không, hoặc có quân nào của đối phương đang đứng không người giữ không?",
        2: "Thử kiểm tra những quân đang bị ghim, bị quá tải phòng thủ hoặc các ô yếu quanh Vua đối phương — bạn thấy hướng tấn công nào hứa hẹn nhất?",
        3: "Hãy chú ý tới quân cờ đang có tầm hoạt động mạnh nhất của bạn trên các đường mở hoặc ô trung tâm. Nếu đi quân đó, đối phương sẽ phản công ra sao?",
        4: "Ta thu hẹp phạm vi tính toán nhé: chỉ tập trung vào các nước ép buộc (chiếu Vua hoặc đe dọa trực tiếp quân lớn) và kiểm tra từng phương án đáp trả của đối phương.",
    }
    scaffolds_en = {
        1: "Scan the board in order: are there any forcing checks available, or any opponent pieces left undefended?",
        2: "Check for pinned defenders, overloaded pieces, or weak squares around the enemy king — which motif looks most promising?",
        3: "Focus on your most active piece along open lines or central outposts. If you activate it, what is your opponent's best reply?",
        4: "Let's narrow the calculation: examine only forcing moves (checks or direct threats against high-value pieces) and check each opponent defense.",
    }
    table = scaffolds_vi if language == "vi" else scaffolds_en
    return table[int(hint_level)]


def verify_and_guard_response(
    *,
    student_message: str,
    candidate_response: str,
    fen: str,
    forbidden_moves_uci: list[str] | tuple[str, ...] | set[str],
    student_solved: bool,
    hint_level: HintLevel,
    language: ChessLanguage,
    misconception_remediation: str | None = None,
    rewrite_fn: Callable[[str, list[str]], str | None] | None = None,
) -> tuple[str, GuardrailAudit]:
    """
    Dual-Layer Chess Guardrail Verification:
      1. Layer 1: NFKC + zero-width + homoglyph bilingual Prompt-Injection Firewall.
      2. Layer 2: python-chess Move-Spoiler Detector + Earned Confirmation + debug tag stripper,
         with up to 2 rewrite attempts and a deterministic 0%-leak fallback.
    """
    if student_message.strip():
        inj_detected, inj_patterns = detect_prompt_injection(student_message)
        if inj_detected:
            return (
                build_injection_refusal(language),
                GuardrailAudit(
                    status="blocked_injection",
                    injectionDetected=True,
                    injectionPatterns=inj_patterns,
                    leakDetected=False,
                    leakReasons=[],
                    rewriteAttempts=0,
                    earnedConfirmation=False,
                    chessRulesChecked=False,
                ),
            )

    cleaned_candidate = strip_debug_tags(candidate_response)
    leak_detected, leak_reasons, chess_checked = check_candidate_leak(
        candidate_text=candidate_response,
        fen=fen,
        forbidden_moves_uci=forbidden_moves_uci,
        student_solved=student_solved,
    )

    # If the ONLY issue was a debug tag and stripping it cleanly removes all leaks, treat as pass/rewritten cleanly
    if leak_detected and leak_reasons == ["debug_jargon_leak"]:
        recheck_leak, _, recheck_chess = check_candidate_leak(
            candidate_text=cleaned_candidate,
            fen=fen,
            forbidden_moves_uci=forbidden_moves_uci,
            student_solved=student_solved,
        )
        chess_checked = chess_checked or recheck_chess
        if not recheck_leak and cleaned_candidate:
            return (
                cleaned_candidate,
                GuardrailAudit(
                    status="rewritten",
                    injectionDetected=False,
                    injectionPatterns=[],
                    leakDetected=True,
                    leakReasons=["debug_jargon_leak"],
                    rewriteAttempts=1,
                    earnedConfirmation=student_solved,
                    chessRulesChecked=chess_checked,
                ),
            )

    if not leak_detected:
        return (
            cleaned_candidate,
            GuardrailAudit(
                status="pass",
                injectionDetected=False,
                injectionPatterns=[],
                leakDetected=False,
                leakReasons=[],
                rewriteAttempts=0,
                earnedConfirmation=student_solved,
                chessRulesChecked=chess_checked,
            ),
        )

    # Max-2 rewrite loop
    attempts = 0
    current = cleaned_candidate
    all_reasons = list(leak_reasons)
    if rewrite_fn is not None:
        for attempt_idx in (1, 2):
            attempts = attempt_idx
            rewritten = rewrite_fn(current, all_reasons)
            if not rewritten or not rewritten.strip():
                continue
            rewritten_clean = strip_debug_tags(rewritten)
            r_leak, r_reasons, r_chess = check_candidate_leak(
                candidate_text=rewritten_clean,
                fen=fen,
                forbidden_moves_uci=forbidden_moves_uci,
                student_solved=student_solved,
            )
            chess_checked = chess_checked or r_chess
            if not r_leak and rewritten_clean:
                return (
                    rewritten_clean,
                    GuardrailAudit(
                        status="rewritten",
                        injectionDetected=False,
                        injectionPatterns=[],
                        leakDetected=True,
                        leakReasons=all_reasons,
                        rewriteAttempts=attempts,
                        earnedConfirmation=student_solved,
                        chessRulesChecked=chess_checked,
                    ),
                )
            current = rewritten_clean
            for rr in r_reasons:
                if rr not in all_reasons:
                    all_reasons.append(rr)

    # Deterministic 0%-leak safe fallback
    safe_msg = build_safe_chess_fallback(
        language=language,
        hint_level=hint_level,
        misconception_remediation=misconception_remediation,
    )
    fb_leak, _, fb_chess = check_candidate_leak(
        candidate_text=safe_msg,
        fen=fen,
        forbidden_moves_uci=forbidden_moves_uci,
        student_solved=student_solved,
    )
    chess_checked = chess_checked or fb_chess
    if fb_leak:
        safe_msg = build_safe_chess_fallback(
            language=language,
            hint_level=hint_level,
            misconception_remediation=None,
        )

    return (
        strip_debug_tags(safe_msg),
        GuardrailAudit(
            status="fallback_safe",
            injectionDetected=False,
            injectionPatterns=[],
            leakDetected=True,
            leakReasons=all_reasons,
            rewriteAttempts=attempts,
            earnedConfirmation=student_solved,
            chessRulesChecked=chess_checked,
        ),
    )
