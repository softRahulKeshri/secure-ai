"""What every AI model adapter must look like, so the chat service can use any of them."""

from dataclasses import dataclass
from typing import Protocol


class ProviderError(Exception):
    """The model failed, timed out or is unavailable. The message must not reach the user."""


@dataclass
class ProviderResult:
    text: str
    model: str  # the exact model that answered, e.g. "gemini-3.8-flash" (prices differ per model)
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


class ModelProvider(Protocol):
    """Any class with this method counts as a provider (SmolLM2, Gemini, a fake for testing)."""

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> ProviderResult:
        """messages: earlier turns plus the new question, as {"role": "user"|"assistant", "content": ...}."""
        ...