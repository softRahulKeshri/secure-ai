"""Which provider answers for each model name the router can pick. A server-side allowlist."""

from ml.model_router import LARGE_MODEL, SMALL_MODEL

from app.providers.base import ModelProvider
from app.providers.fake import FakeProvider

_PROVIDERS: dict[str, ModelProvider] = {
    SMALL_MODEL: FakeProvider(SMALL_MODEL),
    LARGE_MODEL: FakeProvider(LARGE_MODEL),
}


def get_provider(model_name: str) -> ModelProvider:
    try:
        return _PROVIDERS[model_name]
    except KeyError:
        raise ValueError(f"No provider for model {model_name!r}") from None