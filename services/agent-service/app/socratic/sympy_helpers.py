from __future__ import annotations

import re
from typing import Any

import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)

_SAFE_LOCALS: dict[str, Any] = {
    "x": sp.Symbol("x"),
    "y": sp.Symbol("y"),
    "z": sp.Symbol("z"),
    "t": sp.Symbol("t"),
    "u": sp.Symbol("u"),
    "n": sp.Symbol("n"),
    "k": sp.Symbol("k"),
    "a": sp.Symbol("a"),
    "b": sp.Symbol("b"),
    "c": sp.Symbol("c"),
    "C": sp.Symbol("C"),
    "e": sp.E,
    "E": sp.E,
    "pi": sp.pi,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "ln": sp.log,
    "log": sp.log,
    "exp": sp.exp,
    "sqrt": sp.sqrt,
    "abs": sp.Abs,
}

_EQUATION_LHS_RE = re.compile(
    r"^(?:[A-Za-z]'?(?:\(\s*[-+]?[A-Za-z0-9_.]+\s*\))?|dy/dx|ans|answer)$"
)


def normalize_latex_math(raw: str) -> str:
    text = raw.strip()
    if not text:
        return ""
    # Remove dollar delimiters
    text = text.replace("$$", "").replace("$", "")
    # Preserve explicit LaTeX set braces \{ ... \} -> { ... } before stripping wrappers
    text = text.replace("\\{", "{").replace("\\}", "}")
    # Remove common LaTeX spacing/display wrappers
    text = re.sub(r"\\left|\\right|\\quad|\\,|\\;|\\!", "", text)
    # Convert \frac{a}{b} (handles simple nested braces up to 4 levels)
    for _ in range(4):
        new_text = re.sub(
            r"\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}",
            r"((\1)/(\2))",
            text,
        )
        if new_text == text:
            break
        text = new_text
    for _ in range(3):
        new_text = re.sub(
            r"\\sqrt\s*\{([^{}]+)\}",
            r"sqrt(\1)",
            text,
        )
        if new_text == text:
            break
        text = new_text

    replacements = {
        "\\cdot": "*",
        "\\times": "*",
        "\\div": "/",
        "\\pi": "pi",
        "\\sin": "sin",
        "\\cos": "cos",
        "\\tan": "tan",
        "\\ln": "ln",
        "\\log": "log",
        "\\exp": "exp",
        "\\le": "<=",
        "\\leq": "<=",
        "\\ge": ">=",
        "\\geq": ">=",
        "\\neq": "!=",
        "≤": "<=",
        "≥": ">=",
        "−": "-",
        "–": "-",
        "×": "*",
        "÷": "/",
        "²": "^2",
        "³": "^3",
    }
    for src, dst in replacements.items():
        text = text.replace(src, dst)

    # Convert e^{expr} or e^x -> exp(...)
    for _ in range(2):
        text = re.sub(r"\be\^\{([^{}]+)\}", r"exp(\1)", text)
    text = re.sub(r"\be\^([A-Za-z0-9_]+)", r"exp(\1)", text)

    # Convert exponent/subscript grouping ^{...} / _{...} -> ^(...) / _(...) while preserving set braces {...}
    for _ in range(3):
        new_text = re.sub(r"\^\{([^{}]+)\}", r"^(\1)", text)
        new_text = re.sub(r"_\{([^{}]+)\}", r"_(\1)", new_text)
        if new_text == text:
            break
        text = new_text

    return text.strip()


def split_solution_roots(raw: str) -> list[str]:
    norm = normalize_latex_math(raw)
    if not norm:
        return []
    cleaned = re.sub(r"^\s*\{|\}\s*$", "", norm).strip()
    parts = re.split(r"\s*(?:,|;|\bor\b|\bhoặc\b)\s*", cleaned, flags=re.IGNORECASE)
    out: list[str] = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if "=" in p and not any(op in p for op in ("<=", ">=", "!=", "==")):
            lhs, rhs = p.split("=", 1)
            if _EQUATION_LHS_RE.match(lhs.strip()):
                p = rhs.strip()
            else:
                p = rhs.strip()
        out.append(p)
    return out


def try_parse_sympy(raw: str) -> sp.Expr | None:
    norm = normalize_latex_math(raw)
    if not norm or len(norm) > 200:
        return None
    # Set notation {a, b} is not a single scalar/algebraic expression
    if norm.startswith("{") and norm.endswith("}"):
        return None

    # Handle "x = <rhs>", "y(1) = <rhs>", "f'(x) = <rhs>" -> parse RHS
    if "=" in norm and not any(op in norm for op in ("<=", ">=", "!=", "==")):
        parts = norm.split("=")
        if len(parts) == 2:
            lhs, rhs = parts[0].strip(), parts[1].strip()
            if _EQUATION_LHS_RE.match(lhs):
                norm = rhs

    # Reject obvious prose sentences or multi-letter non-function words (e.g. "nh", "Solve")
    words = re.findall(r"[A-Za-zÀ-ỹ]{2,}", norm)
    known_funcs = {"sin", "cos", "tan", "log", "ln", "exp", "sqrt", "abs", "pi", "inf"}
    non_func_words = [w for w in words if w.lower() not in known_funcs]
    if non_func_words:
        return None

    try:
        expr = parse_expr(norm, local_dict=_SAFE_LOCALS, transformations=TRANSFORMATIONS, evaluate=True)
        if isinstance(expr, sp.Basic):
            return expr  # type: ignore[return-value]
        return None
    except Exception:
        return None


def _strip_constant_c(expr: sp.Expr) -> sp.Expr:
    c_sym = sp.Symbol("C")
    c_lower = sp.Symbol("c")
    out = expr.subs({c_sym: 0, c_lower: 0})
    return sp.simplify(out)


def _parse_canonical_inequality(norm: str) -> tuple[str, str, sp.Expr] | None:
    """
    Parses simple linear/bound inequalities in either orientation:
      - 'x < -3' -> ('x', '<', -3)
      - '-3 > x' -> ('x', '<', -3)
    """
    m = re.match(r"^\s*(.+?)\s*(<=|>=|<|>)\s*(.+?)\s*$", norm)
    if not m:
        return None
    lhs_s, op, rhs_s = m.groups()
    flip = {"<": ">", ">": "<", "<=": ">=", ">=": "<="}
    if re.fullmatch(r"[a-zA-Z]", lhs_s):
        rhs_e = try_parse_sympy(rhs_s)
        if rhs_e is not None:
            return lhs_s, op, rhs_e
    if re.fullmatch(r"[a-zA-Z]", rhs_s):
        lhs_e = try_parse_sympy(lhs_s)
        if lhs_e is not None:
            return rhs_s, flip[op], lhs_e
    return None


def are_expressions_equivalent(
    student_raw: str,
    target_raw: str,
    *,
    allow_without_constant_c: bool = False,
    numeric_tol: float = 1e-6,
) -> tuple[bool, bool]:
    """
    Returns (is_equivalent, sympy_checked).
    Handles:
      - single algebraic expressions / numbers / function evaluations (y(1) = 3e^2)
      - comma/semicolon/or-separated solution sets (e.g., "x = 2, -2", "{2, 3}", "±2")
      - simple inequalities in both orientations ("x < -3" vs "-3 > x")
    """
    s_norm = normalize_latex_math(student_raw)
    t_norm = normalize_latex_math(target_raw)
    if not s_norm or not t_norm:
        return False, False

    # Handle +/- (pm) expansion in target or student
    if "\\pm" in s_norm or "±" in s_norm:
        s_plus = s_norm.replace("\\pm", "+").replace("±", "+")
        s_minus = s_norm.replace("\\pm", "-").replace("±", "-")
        s_norm = f"{s_plus}, {s_minus}"
    if "\\pm" in t_norm or "±" in t_norm:
        t_plus = t_norm.replace("\\pm", "+").replace("±", "+")
        t_minus = t_norm.replace("\\pm", "-").replace("±", "-")
        t_norm = f"{t_plus}, {t_minus}"

    # Inequality check (both var < bound and bound > var)
    ineq_s = _parse_canonical_inequality(s_norm)
    ineq_t = _parse_canonical_inequality(t_norm)
    if ineq_s is not None and ineq_t is not None:
        s_var, s_op, e_s = ineq_s
        t_var, t_op, e_t = ineq_t
        try:
            eq = s_var == t_var and s_op == t_op and sp.simplify(e_s - e_t) == 0
            return bool(eq), True
        except Exception:
            pass

    # Multi-root set comparison (e.g. "2, -2", "{2, 3}", "x = -2 or x = 2")
    t_parts = split_solution_roots(t_norm)
    s_parts = split_solution_roots(s_norm)
    if len(t_parts) > 1 or len(s_parts) > 1:
        t_exprs = [try_parse_sympy(p) for p in t_parts]
        s_exprs = [try_parse_sympy(p) for p in s_parts]
        if all(x is not None for x in t_exprs) and all(x is not None for x in s_exprs):
            if len(t_exprs) == len(s_exprs):
                used: set[int] = set()
                matched = 0
                for se in s_exprs:
                    for idx, te in enumerate(t_exprs):
                        if idx in used:
                            continue
                        try:
                            if sp.simplify(se - te) == 0:  # type: ignore[operator]
                                used.add(idx)
                                matched += 1
                                break
                        except Exception:
                            continue
                if matched == len(t_exprs):
                    return True, True
            return False, True

    # Single expression equivalence
    s_expr = try_parse_sympy(s_norm)
    t_expr = try_parse_sympy(t_norm)
    if s_expr is None or t_expr is None:
        return False, False

    try:
        if sp.simplify(s_expr - t_expr) == 0:
            return True, True
        if allow_without_constant_c:
            if sp.simplify(_strip_constant_c(s_expr) - _strip_constant_c(t_expr)) == 0:
                return True, True
        if s_expr.is_number and t_expr.is_number:
            diff_val = abs(complex(sp.N(s_expr) - sp.N(t_expr)))
            if diff_val < numeric_tol:
                return True, True
    except Exception:
        return False, True

    return False, True


def extract_math_candidates_from_text(text: str) -> list[str]:
    """
    Extracts candidate expressions/numbers ONLY from mathematical contexts,
    deliberately skipping scaffold step labels like 'Bước 2', 'Step 2', 'L2', '2 hạng tử'.
    """
    candidates: list[str] = []
    # 1. LaTeX math spans $$...$$ and $...$
    for m in re.finditer(r"\$\$(.+?)\$\$|\$([^$]+?)\$", text, flags=re.DOTALL):
        span = (m.group(1) or m.group(2) or "").strip()
        if span:
            candidates.append(span)

    # 2. Inline code spans `...` containing math operators or digits
    for m in re.finditer(r"`([^`]+)`", text):
        span = m.group(1).strip()
        if re.search(r"[0-9=+\-*/^]|\\frac|\\sqrt", span):
            candidates.append(span)

    # Mask out step labels before scanning prose equations/answers
    masked = re.sub(
        r"\b(?:Bước(?:\s+thứ)?|Step|Gợi ý|Hint|Mức|Level|L|Tier|Tầng|Hạng tử|Vế|Bậc)\s*(?:thứ|số|no\.?|[-:#])?\s*[1-4]\b",
        " ",
        text,
        flags=re.IGNORECASE,
    )

    # 3. Explicit prose equation / inequality / answer phrases
    # Capture multi-root prose like "x = 3 hoặc x = 2" or "x = 2, 3"
    for m in re.finditer(
        r"(?:[A-Za-z]'?(?:\([^)]+\))?\s*=\s*[^\s,;.\n!?]+(?:\s*(?:,|or|hoặc)\s*(?:[A-Za-z]'?(?:\([^)]+\))?\s*=\s*)?[^\s,;.\n!?]+)+)",
        masked,
        flags=re.IGNORECASE,
    ):
        val = m.group(0).strip().rstrip(".,;:!?")
        if val:
            candidates.append(val)

    eq_patterns = [
        # Single assignment LHS = RHS (supports y(1) = 3e^2, x = -3/2, etc.)
        r"(?:[A-Za-z]'?(?:\([^)]+\))?\s*=\s*)([^\s,;.\n!?]+(?:\s*[+\-*/^]\s*[^\s,;.\n!?]+)*)",
        # Prose answer-reveal phrases in VI & EN ("we obtain 12", "ta thu được 12", "đáp án là 42")
        r"\b(?:đáp án|kết quả|nghiệm|giá trị|answer|result|equals|obtain|get|yields?|thu được|nhận được|suy ra)\b(?:\s+(?:là|bằng|is|equals))?\s*[:=]?\s*([-+]?\d+(?:[./]\d+)?|[A-Za-z0-9_^*+\-/()]+)",
    ]
    for pat in eq_patterns:
        for m in re.finditer(pat, masked, flags=re.IGNORECASE):
            val = m.group(1).strip().rstrip(".,;:!?")
            if val:
                candidates.append(val)

    # Inequalities in either orientation: "x < -3" or "-3 > x"
    for m in re.finditer(
        r"(?<![A-Za-z0-9_])(?:[-+]?\d+(?:[./]\d+)?|[A-Za-z])\s*(?:<=|>=|<|>)\s*(?:[-+]?\d+(?:[./]\d+)?|[A-Za-z])(?![A-Za-z0-9_])",
        masked,
    ):
        val = m.group(0).strip().rstrip(".,;:!?")
        if val:
            candidates.append(val)

    # Deduplicate preserving order
    seen: set[str] = set()
    unique: list[str] = []
    for c in candidates:
        if c not in seen:
            seen.add(c)
            unique.append(c)
    return unique
