"""Response shapes for the admin dashboard."""

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel


class Totals(BaseModel):
    messages: int
    active_users: int
    answered: int
    blocked_input: int    # stopped before any model: cost nothing
    blocked_output: int   # the answer was stopped by the output guard
    errors: int
    masked: int           # questions where personal data was hidden
    prompt_tokens: int
    completion_tokens: int
    cost_usd: Decimal
    avg_latency_ms: int | None
    unpriced: int         # answered by a model with no known price


class ModelUsage(BaseModel):
    model: str
    messages: int
    prompt_tokens: int
    completion_tokens: int
    cost_usd: Decimal
    avg_latency_ms: int | None


class DayUsage(BaseModel):
    day: date
    messages: int
    blocked: int
    cost_usd: Decimal


class Overview(BaseModel):
    since: datetime
    totals: Totals
    by_model: list[ModelUsage]
    by_day: list[DayUsage]


class UserUsage(BaseModel):
    user_id: int
    email: str
    full_name: str
    messages: int
    answered: int
    blocked: int
    masked: int
    errors: int
    small_model: int
    large_model: int
    tokens: int
    cost_usd: Decimal
    last_active: datetime | None


class UserUsageList(BaseModel):
    since: datetime
    users: list[UserUsage]


class AdminMessage(BaseModel):
    """Everything about one message. Admin only: includes scores and reasons."""

    id: int
    created_at: datetime
    user_id: int
    user_email: str
    conversation_id: int
    chat_deleted: bool
    status: str
    severity: str
    masked_prompt: str
    answer: str | None
    pii_types: list[str]
    injection_score: float | None
    block_reason: str | None
    model: str | None
    route_reason: str | None
    prompt_tokens: int | None
    completion_tokens: int | None
    cost_usd: Decimal | None
    latency_ms: int | None


class AdminMessageList(BaseModel):
    messages: list[AdminMessage]
    has_more: bool


class ReasonCost(BaseModel):
    reason: str
    messages: int
    cost_usd: Decimal


class HeavyUser(BaseModel):
    user_id: int
    email: str
    large_model_messages: int
    cost_usd: Decimal
    share_of_cost: float  # 0.25 = a quarter of all model cost


class Savings(BaseModel):
    since: datetime
    large_model_cost_usd: Decimal
    by_route_reason: list[ReasonCost]  # which router rule sends the most paid traffic
    fallback_messages: int             # small model failed, so the paid model answered
    fallback_cost_usd: Decimal
    cheaper_model: str
    cost_with_cheaper_model_usd: Decimal  # the same tokens at the cheaper model's price today
    heavy_users: list[HeavyUser]
    blocked_before_model: int          # attacks stopped before any model was paid
    tips: list[str]