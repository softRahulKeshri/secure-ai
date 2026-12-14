"""Model prices, so every answer can be given a cost. Source: Google's Gemini API pricing page."""

import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime
from decimal import Decimal

logger = logging.getLogger(__name__)

MILLION = Decimal(1_000_000)


@dataclass(frozen=True)
class Price:
    valid_from: date
    input_per_million: Decimal   # US dollars per 1 million input tokens
    output_per_million: Decimal  # per 1 million output tokens (thinking included)


# Newest price last. Checked against ai.google.dev pricing (Standard tier) in December 2026.
PRICES: dict[str, list[Price]] = {
    "gemini-3.8-flash": [
        Price(date(2026, 1, 1), Decimal("0.75"), Decimal("3.75")),
        Price(date(2027, 1, 1), Decimal("1.50"), Decimal("7.50")),
    ],
    "gemini-3.5-flash-lite": [
        Price(date(2026, 1, 1), Decimal("0.30"), Decimal("2.50")),
    ],
}

# Models that cost nothing per message: ours, running on our own server, and the development stand-in
FREE_MODELS = {"SmolLM2-360M-Instruct", "gemini-standin"}


def price_on(model: str, day: date) -> Price | None:
    """The price that applied to this model on this day."""
    applicable = [p for p in PRICES.get(model, []) if p.valid_from <= day]
    return applicable[-1] if applicable else None


def cost_usd(model: str, prompt_tokens: int | None, completion_tokens: int | None,
             day: date | None = None) -> Decimal | None:
    """Dollar cost of one answer. None when we can't know it (unknown model or no token counts)."""
    if model in FREE_MODELS:
        return Decimal(0)
    price = price_on(model, day or datetime.now(UTC).date())
    if price is None or prompt_tokens is None or completion_tokens is None:
        logger.warning("No price for model %s: its cost is left empty", model)
        return None
    cost = (prompt_tokens * price.input_per_million + completion_tokens * price.output_per_million) / MILLION
    return cost.quantize(Decimal("0.000001"))  # 6 decimal places, like the column