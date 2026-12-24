from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any

import httpx


@dataclass(frozen=True)
class ProviderTarget:
    name: str
    base_url: str
    api_key: str
    model: str


class ReconciliationLlmClient:
    """OpenAI-compatible failover client: Beeknoee -> OpenRouter -> OpenAI -> deterministic."""

    def __init__(self, timeout_seconds: float = 12.0) -> None:
        self.timeout_seconds = timeout_seconds

    def mode(self) -> str:
        raw = os.getenv("AGENT_LLM_MODE", "auto").strip().lower()
        return raw if raw in ("auto", "deterministic") else "auto"

    def _providers(self) -> list[ProviderTarget]:
        if self.mode() == "deterministic":
            return []

        providers: list[ProviderTarget] = []

        beeknoee_key = os.getenv("BEEKNOEE_API_KEY", "").strip()
        if beeknoee_key:
            beeknoee_url = (
                os.getenv("BEEKNOEE_BASE_URL", "https://platform.beeknoee.com/v1").strip().rstrip("/")
            )
            beeknoee_model = os.getenv("BEEKNOEE_MODEL", "bee/gpt-6-luna").strip() or "bee/gpt-6-luna"
            providers.append(
                ProviderTarget(
                    name="beeknoee",
                    base_url=beeknoee_url,
                    api_key=beeknoee_key,
                    model=beeknoee_model,
                )
            )

        openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip()
        if openrouter_key:
            openrouter_url = (
                os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1").strip().rstrip("/")
            )
            openrouter_model = (
                os.getenv("OPENROUTER_MODEL", "deepseek/deepseek-v4-flash-0731").strip()
                or "deepseek/deepseek-v4-flash-0731"
            )
            providers.append(
                ProviderTarget(
                    name="openrouter",
                    base_url=openrouter_url,
                    api_key=openrouter_key,
                    model=openrouter_model,
                )
            )

        openai_key = os.getenv("OPENAI_API_KEY", "").strip()
        if openai_key:
            openai_url = (
                os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").strip().rstrip("/")
            )
            openai_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini"
            providers.append(
                ProviderTarget(
                    name="openai",
                    base_url=openai_url,
                    api_key=openai_key,
                    model=openai_model,
                )
            )

        return providers

    def is_live_configured(self) -> bool:
        return len(self._providers()) > 0

    def chat_completion(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        image_base64: str | None = None,
        image_mime: str = "image/png",
        temperature: float = 0.1,
        max_tokens: int = 800,
        json_mode: bool = False,
        allow_live: bool = True,
    ) -> tuple[str | None, str]:
        """Returns (response_text_or_None, provider_used_name)."""
        if not allow_live:
            return None, "deterministic"

        providers = self._providers()
        if not providers:
            return None, "deterministic"

        if image_base64:
            user_content: Any = [
                {"type": "text", "text": user_prompt},
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:{image_mime};base64,{image_base64}"},
                },
            ]
        else:
            user_content = user_prompt

        messages: list[dict[str, Any]] = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ]

        for target in providers:
            try:
                payload: dict[str, Any] = {
                    "model": target.model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                if json_mode:
                    payload["response_format"] = {"type": "json_object"}

                headers = {
                    "Authorization": f"Bearer {target.api_key}",
                    "Content-Type": "application/json",
                }
                if target.name == "openrouter":
                    headers["HTTP-Referer"] = "https://verune.vercel.app"
                    headers["X-Title"] = "Verune B2B Invoice Reconciliation"

                with httpx.Client(timeout=self.timeout_seconds) as client:
                    resp = client.post(
                        f"{target.base_url}/chat/completions",
                        headers=headers,
                        json=payload,
                    )
                    if resp.status_code >= 400:
                        continue
                    data = resp.json()
                    choices = data.get("choices") or []
                    if not choices:
                        continue
                    content = choices[0].get("message", {}).get("content", "")
                    if isinstance(content, str) and content.strip():
                        return content.strip(), target.name
            except Exception:
                continue

        return None, "deterministic"

    def chat_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        image_base64: str | None = None,
        image_mime: str = "image/png",
        temperature: float = 0.1,
        max_tokens: int = 900,
        allow_live: bool = True,
    ) -> tuple[dict[str, Any] | None, str]:
        text, provider = self.chat_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            image_base64=image_base64,
            image_mime=image_mime,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=True,
            allow_live=allow_live,
        )
        if not text:
            return None, provider

        cleaned = text.strip()
        if cleaned.startswith("```"):
            lines = cleaned.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            cleaned = "\n".join(lines).strip()

        try:
            parsed = json.loads(cleaned)
            if isinstance(parsed, dict):
                return parsed, provider
        except Exception:
            start = cleaned.find("{")
            end = cleaned.rfind("}")
            if start != -1 and end > start:
                try:
                    parsed = json.loads(cleaned[start : end + 1])
                    if isinstance(parsed, dict):
                        return parsed, provider
                except Exception:
                    pass
        return None, provider


default_llm_client = ReconciliationLlmClient()
