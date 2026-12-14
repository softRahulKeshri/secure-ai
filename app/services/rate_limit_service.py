"""Rate limits: count requests per key in fixed time windows, stored in PostgreSQL."""

import logging
import math
import random
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import RateLimitCounter

logger = logging.getLogger(__name__)

CLEANUP_CHANCE = 0.01  # about 1 request in 100 also deletes old counters


@dataclass(frozen=True)
class Limit:
    name: str
    max_hits: int
    window_seconds: int


def chat_minute() -> Limit:
    return Limit("chat-minute", get_settings().chat_per_minute, 60)


def chat_day() -> Limit:
    return Limit("chat-day", get_settings().chat_per_day, 86400)


def chat_blocked() -> Limit:
    return Limit("chat-blocked", get_settings().chat_blocked_per_hour, 3600)


def login_ip() -> Limit:
    return Limit("login-ip", get_settings().login_per_ip, 900)


def login_account() -> Limit:
    return Limit("login-account", get_settings().login_per_account, 900)


def signup_ip() -> Limit:
    return Limit("signup-ip", get_settings().signup_per_ip, 3600)


def hit(db: Session, limit: Limit, who: str) -> None:
    """Count one request. Over the limit: 429 with how long to wait."""
    count, retry_after = _add(db, limit, who, 1)
    if count > limit.max_hits:
        _refuse(limit, who, retry_after)


def check(db: Session, limit: Limit, who: str) -> None:
    """Refuse if the limit is already reached, without counting this request."""
    count, retry_after = _add(db, limit, who, 0)
    if count >= limit.max_hits:
        _refuse(limit, who, retry_after)


def record(db: Session, limit: Limit, who: str) -> None:
    """Count something that happened (e.g. a blocked attack), without refusing anything now."""
    _add(db, limit, who, 1)


def _add(db: Session, limit: Limit, who: str, amount: int) -> tuple[int, int]:
    """Add to the counter in one atomic statement. Returns (count now, seconds left in the window)."""
    if not get_settings().rate_limit_enabled:
        return 0, 0
    now = datetime.now(UTC)
    start_seconds = int(now.timestamp()) // limit.window_seconds * limit.window_seconds
    window_start = datetime.fromtimestamp(start_seconds, UTC)
    statement = (
        insert(RateLimitCounter)
        .values(key=f"{limit.name}:{who}", window_start=window_start, count=amount)
        .on_conflict_do_update(  # row exists: add to it, in the same statement
            index_elements=["key", "window_start"],
            set_={"count": RateLimitCounter.count + amount},
        )
        .returning(RateLimitCounter.count)
    )
    count = db.execute(statement).scalar_one()
    if random.random() < CLEANUP_CHANCE:
        db.execute(delete(RateLimitCounter).where(
            RateLimitCounter.window_start < now - timedelta(days=2)))
    db.commit()
    retry_after = math.ceil(start_seconds + limit.window_seconds - now.timestamp())
    return count, max(retry_after, 1)


def _refuse(limit: Limit, who: str, retry_after: int) -> None:
    logger.warning("Rate limit %s reached for %s", limit.name, who)
    raise AppError(429, "rate_limited", "Too many requests. Please wait and try again.",
                   headers={"Retry-After": str(retry_after)})