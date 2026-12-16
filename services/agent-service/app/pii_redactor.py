from __future__ import annotations

import re

_TOKEN_RE = re.compile(
    r"\b(?:Bearer\s+[A-Za-z0-9._-]{16,}|sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b"
)
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_CARD_RE = re.compile(r"(?<![0-9A-Za-z-])(?:\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}|\d{13,19})(?![0-9A-Za-z-])")
_CCCD_RE = re.compile(r"(?<![0-9A-Za-z-])0\d{11}(?![0-9A-Za-z-])")
_VN_PHONE_RE = re.compile(
    r"(?<![0-9A-Za-z-])(?:\+84[ .-]?|84[ .-]?|0)(?:3|5|7|8|9)(?:[ .-]?\d){8}(?![0-9A-Za-z-])"
)


def redact_pii_text(text: str) -> tuple[str, int]:
    """Deterministically mask personal contact IDs, cards, and secrets before external LLM calls."""
    if not text:
        return text, 0

    total = 0
    current = text
    for pattern, token in (
        (_TOKEN_RE, "[TOKEN_ẨN]"),
        (_EMAIL_RE, "[EMAIL_ẨN]"),
        (_CARD_RE, "[THẺ_ẨN]"),
        (_CCCD_RE, "[CCCD_ẨN]"),
        (_VN_PHONE_RE, "[SĐT_ẨN]"),
    ):
        current, count = pattern.subn(token, current)
        total += count
    return current, total
