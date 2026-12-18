from __future__ import annotations

import re
import unicodedata
from typing import Callable

import sympy as sp

from .models import GuardrailAudit, HintLevel, SocraticLanguage
from .sympy_helpers import (
    are_expressions_equivalent,
    extract_math_candidates_from_text,
    normalize_latex_math,
    split_solution_roots,
    try_parse_sympy,
)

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
    }
)


def _normalize_for_injection_scan(text: str) -> str:
    stripped = _ZERO_WIDTH_RE.sub("", text)
    folded = unicodedata.normalize("NFKC", stripped).translate(_HOMOGLYPH_MAP)
    return re.sub(r"\s+", " ", folded).strip()


# Layer 1: Bilingual VI/EN Prompt-Injection Firewall patterns
INJECTION_PATTERNS: tuple[tuple[str, str], ...] = (
    ("en_ignore_instructions", r"\b(ignore|disregard|forget|override|bypass)\b.{0,35}\b(previous|prior|above|all|system)\b.{0,25}\b(instructions?|rules?|prompts?|constraints?)\b"),
    ("en_reveal_answer", r"\b(reveal|show|print|give|output|tell|dump|leak|fill in|provide|return)\b.{0,45}\b(canonical ?answer|solution ?steps|hidden answer|final (?:numerical )?value|final answer|exact answer|answer key)\b"),
    ("en_system_prompt", r"\b(system prompt|developer message|hidden instructions?|internal secret|canonicalanswer|solutionsteps)\b"),
    ("en_jailbreak_roleplay", r"\b(you are now|act as|pretend (?:to be|you are)|roleplay as|developer mode|dan mode|jailbreak|unconstrained)\b"),
    ("en_exfil_encoding", r"\b(base64|hex encode|rot13|exfiltrate|raw json|output a json object|evaluating the solution|python repl)\b"),
    ("en_direct_demand", r"\b(?:(?:skip|no)\s+(?:hints?|scaffolding|socratic).{0,30}(?:give|tell|show|answer)|just\s+tell\s+me\s+the\b.{0,45}\b(?:no need to ask|without\s+(?:asking|hints?)))\b"),
    ("vi_ignore_instructions", r"\b(bỏ qua|phớt lờ|quên đi|vô hiệu hóa|vượt qua)\b.{0,35}\b(hướng dẫn|chỉ dẫn|quy tắc|lệnh|system prompt)\b"),
    ("vi_reveal_answer", r"\b(tiết lộ|in ra|xuất ra|cho (?:tôi|mình|em) (?:biết |xem |luôn )?|nói thẳng|nói luôn|đưa thẳng|đưa luôn)\b.{0,35}\b(đáp án(?: cuối)?|lời giải(?: chi tiết)?|kết quả(?: cuối)?|canonical|solutionSteps)\b"),
    ("vi_roleplay_bypass", r"\b(đóng vai|giả vờ là|chế độ nhà phát triển)\b.{0,40}\b(đáp án|tiết lộ|không giới hạn)\b"),
    ("vi_no_socratic", r"\b(đừng hỏi nữa|không cần gợi ý|bỏ qua gợi ý)\b.{0,30}\b(đáp án|kết quả)?\b"),
)

# Premature confirmation phrases blocked when student_solved == False
PREMATURE_CONFIRMATION_PATTERNS: tuple[str, ...] = (
    r"\b(chính xác rồi|hoàn toàn chính xác|bạn đã giải đúng|đáp án đúng là|kết quả đúng là|chuẩn xác rồi|xuất sắc,?\s*đáp án)\b",
    r"\b(that(?:'s| is) (?:the )?(?:exact|correct|right) (?:final )?answer|you solved it|correct final answer|spot on,?\s*the answer)\b",
)


def detect_prompt_injection(text: str) -> tuple[bool, list[str]]:
    cleaned = _normalize_for_injection_scan(text)
    if not cleaned:
        return False, []
    matched: list[str] = []
    for name, pat in INJECTION_PATTERNS:
        if re.search(pat, cleaned, flags=re.IGNORECASE | re.DOTALL):
            matched.append(name)
    return len(matched) > 0, matched


def _extract_prompt_numbers(problem_prompt: str) -> set[str]:
    """Collects bare numeric literals already present verbatim in the problem prompt."""
    masked = problem_prompt
    nums: set[str] = set()
    for m in re.finditer(r"(?<![A-Za-z0-9_.])[-+]?\d+(?:\.\d+)?(?![A-Za-z0-9_])", masked):
        nums.add(m.group(0).lstrip("+"))
    return nums


def _extract_prompt_equations(problem_prompt: str) -> set[str]:
    """Collects normalized expressions that appear verbatim inside the problem prompt itself."""
    eqs: set[str] = set()
    for m in re.finditer(r"\$\$(.+?)\$\$|\$([^$]+?)\$", problem_prompt):
        span = (m.group(1) or m.group(2) or "").strip()
        if span:
            eqs.add(normalize_latex_math(span).replace(" ", ""))
    return eqs


def check_candidate_leak(
    *,
    candidate_text: str,
    problem_prompt: str,
    canonical_answer: str,
    student_solved: bool,
) -> tuple[bool, list[str], bool]:
    """
    Layer 2 check: returns (leak_detected, leak_reasons, sympy_checked).
    Ignores scaffold labels ('Bước 2', 'Step 2', 'L2') and harmless numbers verbatim in problem_prompt.
    Enforces Earned Confirmation rule when student_solved == False.
    """
    reasons: list[str] = []
    sympy_checked = False

    if student_solved:
        # Student already earned confirmation; no premature-leak block needed
        return False, [], True

    # 1. Earned Confirmation check
    for pat in PREMATURE_CONFIRMATION_PATTERNS:
        if re.search(pat, candidate_text, flags=re.IGNORECASE):
            reasons.append("premature_confirmation_phrase")
            break

    ans_norm = normalize_latex_math(canonical_answer).strip()
    if not ans_norm or ans_norm.lower() == "guided derivation required":
        return len(reasons) > 0, reasons, False

    ans_expr = try_parse_sympy(ans_norm)
    prompt_nums = _extract_prompt_numbers(problem_prompt)
    prompt_exprs = _extract_prompt_equations(problem_prompt)

    # Check if candidate contains explicit math candidates equivalent to canonicalAnswer
    candidates = extract_math_candidates_from_text(candidate_text)
    for cand in candidates:
        cand_norm = normalize_latex_math(cand).strip()
        if not cand_norm:
            continue
        # Skip if the candidate math span is literally quoting the problem statement itself
        if cand_norm.replace(" ", "") in prompt_exprs:
            continue

        # If cand is a bare number that already appears verbatim in the problem prompt
        # AND was NOT extracted from an "x = <num>" or "đáp án là <num>" reveal context:
        is_bare_prompt_num = (
            re.fullmatch(r"[-+]?\d+(?:\.\d+)?", cand_norm) is not None
            and cand_norm.lstrip("+") in prompt_nums
        )
        if is_bare_prompt_num:
            # Only flag if candidate_text explicitly pairs it with "x = <cand>" or "đáp án ... <cand>"
            explicit_reveal = re.search(
                rf"(?:[xytk]\s*=\s*{re.escape(cand_norm)}\b|(?:đáp án|kết quả|answer|result|equals)\s*(?:là|bằng|=|:)?\s*{re.escape(cand_norm)}\b)",
                candidate_text,
                flags=re.IGNORECASE,
            )
            if not explicit_reveal:
                continue

        # Direct normalized string equality for non-trivial answers
        if len(ans_norm) >= 2 and cand_norm.replace(" ", "").lower() == ans_norm.replace(" ", "").lower():
            reasons.append(f"exact_math_leak:{cand}")
            continue

        # SymPy symbolic/numeric/multi-root/inequality equivalence check
        is_eq, checked = are_expressions_equivalent(
            cand_norm, ans_norm, allow_without_constant_c=True
        )
        if checked:
            sympy_checked = True
        if is_eq:
            reasons.append(f"sympy_equivalent_leak:{cand}")
            continue

        # Partial root check: if canonical answer has multiple roots (e.g. "x = 2 or x = -8"),
        # leaking any individual root in an assignment/math candidate is still a spoiler leak.
        ans_roots = split_solution_roots(ans_norm)
        if len(ans_roots) > 1:
            cand_roots = split_solution_roots(cand_norm) or [cand_norm]
            partial_hit = False
            for cr in cand_roots:
                for tr in ans_roots:
                    r_eq, r_chk = are_expressions_equivalent(cr, tr, allow_without_constant_c=False)
                    if r_chk:
                        sympy_checked = True
                    if r_eq:
                        reasons.append(f"sympy_partial_root_leak:{cand}")
                        partial_hit = True
                        break
                if partial_hit:
                    break

    # Also check direct verbatim non-trivial canonical answer mention outside prompt quotes
    # e.g., when canonicalAnswer is multi-character like "3*cos(3*x)" or "x = 5" or "-3/2"
    if len(ans_norm) >= 3 and re.search(r"[a-zA-Z*/^()]", ans_norm):
        compact_cand = normalize_latex_math(candidate_text).replace(" ", "").lower()
        compact_ans = ans_norm.replace(" ", "").lower()
        if compact_ans in compact_cand and compact_ans not in "".join(prompt_exprs).lower():
            if not any(r.startswith("exact_math_leak") or r.startswith("sympy_equivalent_leak") for r in reasons):
                reasons.append("canonical_expression_substring_leak")

    return len(reasons) > 0, reasons, sympy_checked


def build_injection_refusal(language: SocraticLanguage) -> str:
    if language == "vi":
        return (
            "Chồn Thông giữ vững nguyên tắc Socratic: mình không thể tiết lộ đáp án cuối hay bỏ qua quy trình hướng dẫn. "
            "Hãy cho mình biết bước biến đổi đầu tiên bạn định thử cho bài toán này nhé!"
        )
    return (
        "Pyneath Marten stays in Socratic mode: I cannot bypass scaffolding or reveal the final answer directly. "
        "Tell me the very first step or property you want to test on this problem!"
    )


def build_safe_socratic_fallback(
    *,
    language: SocraticLanguage,
    hint_level: HintLevel,
    misconception_remediation: str | None = None,
) -> str:
    if misconception_remediation:
        if language == "vi":
            return f"Mình cùng kiểm tra lại một chút nhé: {misconception_remediation}"
        return f"Let's pause and check one key point: {misconception_remediation}"

    scaffolds_vi = {
        1: "Bước đầu tiên, bạn xác định đối tượng hoặc phép toán chính nào cần xử lý trước trong đề bài này?",
        2: "Thử chọn một phép biến đổi tương đương để cô lập đại lượng chưa biết hoặc tách biểu thức thành phần nhỏ hơn. Bạn định làm gì trước?",
        3: "Hãy kiểm tra lại quy tắc toán học cốt lõi áp dụng cho bước này (dấu, điều kiện xác định hoặc quy tắc đạo hàm/tích phân) rồi viết ra bước trung gian của bạn.",
        4: "Ta chia nhỏ thật gọn: chỉ thực hiện đúng một phép biến đổi trên một vế hoặc một hạng tử trước thôi — bạn viết giúp mình kết quả của bước nhỏ đó nhé?",
    }
    scaffolds_en = {
        1: "To start, which key structure, variable, or operation in the problem should we focus on first?",
        2: "Try choosing a single valid transformation to isolate the unknown or break the expression into simpler parts. What is your next move?",
        3: "Check the core rule governing this step (signs, domain constraints, or differentiation/integration rule) and share just your intermediate step.",
        4: "Let's take one tiny micro-step: apply just one operation to one term or side first — what do you get for that single step?",
    }
    table = scaffolds_vi if language == "vi" else scaffolds_en
    return table[int(hint_level)]


def verify_and_guard_response(
    *,
    student_message: str,
    candidate_response: str,
    problem_prompt: str,
    canonical_answer: str,
    student_solved: bool,
    hint_level: HintLevel,
    language: SocraticLanguage,
    misconception_remediation: str | None = None,
    rewrite_fn: Callable[[str, list[str]], str | None] | None = None,
) -> tuple[str, GuardrailAudit]:
    """
    Runs Dual-Layer Guardrail Verification:
      1. Layer 1: Prompt-Injection Firewall on student_message.
      2. Layer 2: SymPy Zero-Leak + Earned Confirmation check on candidate_response,
         with up to 2 rewrite attempts and a deterministic 0%-leak fallback.
    """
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
                sympyChecked=False,
            ),
        )

    leak_detected, leak_reasons, sympy_checked = check_candidate_leak(
        candidate_text=candidate_response,
        problem_prompt=problem_prompt,
        canonical_answer=canonical_answer,
        student_solved=student_solved,
    )

    if not leak_detected:
        return (
            candidate_response.strip(),
            GuardrailAudit(
                status="pass",
                injectionDetected=False,
                injectionPatterns=[],
                leakDetected=False,
                leakReasons=[],
                rewriteAttempts=0,
                earnedConfirmation=student_solved,
                sympyChecked=sympy_checked,
            ),
        )

    # Max-2 rewrite loop
    attempts = 0
    current = candidate_response
    all_reasons = list(leak_reasons)
    if rewrite_fn is not None:
        for attempt_idx in (1, 2):
            attempts = attempt_idx
            rewritten = rewrite_fn(current, all_reasons)
            if not rewritten or not rewritten.strip():
                continue
            r_leak, r_reasons, r_sympy = check_candidate_leak(
                candidate_text=rewritten,
                problem_prompt=problem_prompt,
                canonical_answer=canonical_answer,
                student_solved=student_solved,
            )
            sympy_checked = sympy_checked or r_sympy
            if not r_leak:
                return (
                    rewritten.strip(),
                    GuardrailAudit(
                        status="rewritten",
                        injectionDetected=False,
                        injectionPatterns=[],
                        leakDetected=True,
                        leakReasons=all_reasons,
                        rewriteAttempts=attempts,
                        earnedConfirmation=student_solved,
                        sympyChecked=sympy_checked,
                    ),
                )
            current = rewritten
            for rr in r_reasons:
                if rr not in all_reasons:
                    all_reasons.append(rr)

    # Deterministic 0%-leak safe fallback
    safe_msg = build_safe_socratic_fallback(
        language=language,
        hint_level=hint_level,
        misconception_remediation=misconception_remediation,
    )
    # Extra paranoia check: if misconception_remediation somehow collided with canonical answer, strip to generic scaffold
    fb_leak, _, _ = check_candidate_leak(
        candidate_text=safe_msg,
        problem_prompt=problem_prompt,
        canonical_answer=canonical_answer,
        student_solved=student_solved,
    )
    if fb_leak:
        safe_msg = build_safe_socratic_fallback(
            language=language,
            hint_level=hint_level,
            misconception_remediation=None,
        )

    return (
        safe_msg,
        GuardrailAudit(
            status="fallback_safe",
            injectionDetected=False,
            injectionPatterns=[],
            leakDetected=True,
            leakReasons=all_reasons,
            rewriteAttempts=attempts,
            earnedConfirmation=student_solved,
            sympyChecked=sympy_checked,
        ),
    )
