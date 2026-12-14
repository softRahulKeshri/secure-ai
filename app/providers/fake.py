"""A stand-in model, used for Gemini when there is no API key (development only)."""

from app.providers.base import ProviderResult


class FakeProvider:
    def __init__(self, name: str) -> None:
        self.name = name

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> ProviderResult:
        question = messages[-1]["content"]
        answer = f"[{self.name} test answer] You asked: {question}"
        # Rough token counts (about 4 characters per token) so the dashboard has numbers to show
        prompt_chars = len(system_prompt) + sum(len(m["content"]) for m in messages)
        return ProviderResult(answer, self.name, prompt_chars // 4, len(answer) // 4)