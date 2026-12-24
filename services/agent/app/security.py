import hmac
import os
from fastapi import Header, HTTPException, status


def verify_internal_secret(
    x_agent_internal_secret: str | None = Header(default=None),
) -> None:
    expected = os.getenv("AGENT_INTERNAL_SECRET", "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Internal service secret is not configured",
        )
    if not x_agent_internal_secret or not hmac.compare_digest(x_agent_internal_secret, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service secret",
        )
