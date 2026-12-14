"""Gemini (Google): the large model, for harder questions. Paid per token."""

import logging
import time

from google import genai
from google.genai import types

# Google does not export these error types publicly yet; the package version is pinned
from google.genai._interactions_errors import APIConnectionError, APIStatusError

from app.core.config import get_settings
from app.providers.base import ProviderError, ProviderResult

logger = logging.getLogger(__name__)

RETRY_STATUS = {408, 429, 500, 502, 503, 504}  # problems that can fix themselves
RETRY_WAIT_SECONDS = 1.0


class GeminiProvider:
    def __init__(self, client: genai.Client | None = None) -> None:
        settings = get_settings()
        # attempts=1 turns off the package's own retries (it would try 5 times); we retry once ourselves
        self._client = client or genai.Client(
            api_key=settings.gemini_api_key.get_secret_value(),
            http_options=types.HttpOptions(retry_options=types.HttpRetryOptions(attempts=1)),
        )

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> ProviderResult:
        settings = get_settings()
        request = {
            "model": settings.gemini_model,
            "system_instruction": system_prompt,
            "input": [_to_step(m) for m in messages],
            "store": False,  # otherwise Google keeps every conversation by default
            "generation_config": {
                "max_output_tokens": settings.gemini_max_output_tokens,
                "thinking_level": "low",  # less hidden thinking: cheaper and faster
            },
            "timeout": settings.gemini_timeout_seconds,
        }
        for attempt in (1, 2):
            try:
                result = self._client.interactions.create(**request)
                break
            except (APIConnectionError, APIStatusError) as exc:  # includes timeouts
                status = getattr(exc, "status_code", None)
                retry = attempt == 1 and (status is None or status in RETRY_STATUS)
                logger.warning("Gemini attempt %s failed (status %s)%s", attempt, status,
                               "; retrying" if retry else "")
                if not retry:
                    raise ProviderError(f"gemini failed: status {status}") from exc
                time.sleep(RETRY_WAIT_SECONDS)

        text = (result.output_text or "").strip()
        if not text:  # e.g. Google's own safety filter stopped the answer
            raise ProviderError(f"gemini gave no text (status {result.status})")
        usage = result.usage
        return ProviderResult(
            text,
            settings.gemini_model,
            usage.total_input_tokens if usage else None,
            # Google bills hidden thinking as output, so count it too
            (usage.total_output_tokens or 0) + (usage.total_thought_tokens or 0) if usage else None,
        )


def _to_step(message: dict[str, str]) -> dict:
    """Our {"role", "content"} turn -> Gemini's step format."""
    step_type = "user_input" if message["role"] == "user" else "model_output"
    return {"type": step_type, "content": [{"type": "text", "text": message["content"]}]}