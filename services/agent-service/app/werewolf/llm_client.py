from __future__ import annotations

import json
import os
import re
import httpx


def _strip_json_fence(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def llm_mode() -> str:
    return os.getenv("AGENT_LLM_MODE", "auto").strip().lower()


def _provider_targets() -> list[tuple[str, str, str, str]]:
    if llm_mode() == "deterministic":
        return []
    targets: list[tuple[str, str, str, str]] = []
    beeknoee_key = os.getenv("BEEKNOEE_API_KEY", "").strip()
    if beeknoee_key:
        base = os.getenv("BEEKNOEE_BASE_URL", "https://api.beeknoee.com/v1").rstrip("/")
        model = os.getenv("BEEKNOEE_MODEL", "gpt-4o-mini").strip()
        targets.append(("beeknoee", f"{base}/chat/completions", beeknoee_key, model))

    openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if openrouter_key:
        model = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini").strip()
        targets.append(("openrouter", "https://openrouter.ai/api/v1/chat/completions", openrouter_key, model))

    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if openai_key:
        model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
        targets.append(("openai", "https://api.openai.com/v1/chat/completions", openai_key, model))
    return targets


def complete_json_with_failover(
    system_prompt: str,
    user_prompt: str,
    timeout_seconds: float = 8.0,
) -> dict | None:
    """Attempt live LLM JSON completion across Beeknoee -> OpenRouter -> OpenAI, returning None cleanly on fallback."""
    targets = _provider_targets()
    if not targets:
        return None
    for provider, endpoint, api_key, model in targets:
        try:
            payload: dict[str, object] = {
                "model": model,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            }
            if provider != "beeknoee":
                payload["temperature"] = 0.25
            with httpx.Client(timeout=timeout_seconds) as client:
                resp = client.post(
                    endpoint,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
                resp.raise_for_status()
                body = resp.json()
                raw = body["choices"][0]["message"]["content"]
                parsed = json.loads(_strip_json_fence(raw))
                if isinstance(parsed, dict):
                    return parsed
        except Exception:
            continue
    return None
