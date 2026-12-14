"""Which provider answers for each model name the router can pick. A server-side allowlist."""

import logging
from functools import lru_cache

from ml.model_router import LARGE_MODEL, SMALL_MODEL

from app.core.config import get_settings
from app.providers.base import ModelProvider
from app.providers.fake import FakeProvider

logger = logging.getLogger(__name__)


@lru_cache
def _providers() -> dict[str, ModelProvider]:
    """Built on first use, then reused (the clients and the loaded model stay in memory)."""
    from app.providers.gemini import GeminiProvider
    from app.providers.smollm import SmolLMProvider

    if get_settings().gemini_api_key.get_secret_value():
        large: ModelProvider = GeminiProvider()
    else:
        logger.warning("No GEMINI_API_KEY: a stand-in answers instead of Gemini (development only)")
        large = FakeProvider("gemini-standin")
    return {SMALL_MODEL: SmolLMProvider(), LARGE_MODEL: large}


def get_provider(model_name: str) -> ModelProvider:
    try:
        return _providers()[model_name]
    except KeyError:
        raise ValueError(f"No provider for model {model_name!r}") from None