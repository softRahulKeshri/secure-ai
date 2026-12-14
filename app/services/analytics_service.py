"""Admin reports: usage, security events and cost. Read only."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import Select, and_, func, select
from sqlalchemy.orm import Session

from app.models import Conversation, Message, MessageStatus, Severity, User
from app.schemas.analytics import (
    AdminMessage,
    DayUsage,
    HeavyUser,
    ModelUsage,
    Overview,
    ReasonCost,
    Savings,
    Totals,
    UserUsage,
)
from app.services.pricing import cost_usd

CHEAPER_MODEL = "gemini-3.5-flash-lite"
FALLBACK_MARK = "small model failed"
LARGE = Message.model.like("gemini%")  # every model name the router calls "gemini"
SEVERITY_ORDER = list(Severity)


def since(days: int) -> datetime:
    return datetime.now(UTC) - timedelta(days=days)


# Reusable pieces: COUNT(*) FILTER (WHERE ...) counts only the rows that match, in the same pass
def _count_if(condition):
    return func.count().filter(condition)


def _sum0(column):
    return func.coalesce(func.sum(column), 0)  # SUM of no rows is NULL: show 0 instead


ANSWERED = Message.status == MessageStatus.ANSWERED
BLOCKED = Message.status.in_([MessageStatus.BLOCKED_INPUT, MessageStatus.BLOCKED_OUTPUT])
MASKED = func.cardinality(Message.pii_types) > 0


def overview(db: Session, days: int) -> Overview:
    start = since(days)
    in_range = Message.created_at >= start
    row = db.execute(
        select(
            func.count(),
            func.count(func.distinct(Message.user_id)),
            _count_if(ANSWERED),
            _count_if(Message.status == MessageStatus.BLOCKED_INPUT),
            _count_if(Message.status == MessageStatus.BLOCKED_OUTPUT),
            _count_if(Message.status == MessageStatus.ERROR),
            _count_if(MASKED),
            _sum0(Message.prompt_tokens),
            _sum0(Message.completion_tokens),
            _sum0(Message.cost_usd),
            func.avg(Message.latency_ms).filter(ANSWERED),
            _count_if(and_(Message.model.is_not(None), Message.prompt_tokens.is_not(None),
                           Message.cost_usd.is_(None))),
        ).where(in_range)
    ).one()
    totals = Totals(
        messages=row[0], active_users=row[1], answered=row[2], blocked_input=row[3],
        blocked_output=row[4], errors=row[5], masked=row[6], prompt_tokens=row[7],
        completion_tokens=row[8], cost_usd=row[9], avg_latency_ms=_int(row[10]), unpriced=row[11],
    )
    by_model = [
        ModelUsage(model=r.model, messages=r.messages, prompt_tokens=r.prompt_tokens,
                   completion_tokens=r.completion_tokens, cost_usd=r.cost, avg_latency_ms=_int(r.latency))
        for r in db.execute(
            select(
                Message.model,
                func.count().label("messages"),
                _sum0(Message.prompt_tokens).label("prompt_tokens"),
                _sum0(Message.completion_tokens).label("completion_tokens"),
                _sum0(Message.cost_usd).label("cost"),
                func.avg(Message.latency_ms).label("latency"),
            )
            .where(in_range, Message.model.is_not(None), Message.status != MessageStatus.ERROR)
            .group_by(Message.model)
            .order_by(func.count().desc())
        )
    ]
    day = func.date_trunc("day", Message.created_at, "UTC").label("day")
    by_day = [
        DayUsage(day=r.day.date(), messages=r.messages, blocked=r.blocked, cost_usd=r.cost)
        for r in db.execute(
            select(day, func.count().label("messages"), _count_if(BLOCKED).label("blocked"),
                   _sum0(Message.cost_usd).label("cost"))
            .where(in_range).group_by(day).order_by(day)
        )
    ]
    return Overview(since=start, totals=totals, by_model=by_model, by_day=by_day)


def users(db: Session, days: int) -> list[UserUsage]:
    """One row per user who sent anything in the period, most expensive first."""
    start = since(days)
    stats = (
        select(
            Message.user_id,
            func.count().label("messages"),
            _count_if(ANSWERED).label("answered"),
            _count_if(BLOCKED).label("blocked"),
            _count_if(MASKED).label("masked"),
            _count_if(Message.status == MessageStatus.ERROR).label("errors"),
            _count_if(and_(Message.model.is_not(None), ~LARGE)).label("small_model"),
            _count_if(LARGE).label("large_model"),
            (_sum0(Message.prompt_tokens) + _sum0(Message.completion_tokens)).label("tokens"),
            _sum0(Message.cost_usd).label("cost"),
            func.max(Message.created_at).label("last_active"),
        )
        .where(Message.created_at >= start)
        .group_by(Message.user_id)
        .subquery()
    )
    rows = db.execute(
        select(User.id, User.email, User.full_name, stats)
        .join(stats, stats.c.user_id == User.id)
        .order_by(stats.c.cost.desc(), stats.c.messages.desc())
    )
    return [
        UserUsage(user_id=r.id, email=r.email, full_name=r.full_name, messages=r.messages,
                  answered=r.answered, blocked=r.blocked, masked=r.masked, errors=r.errors,
                  small_model=r.small_model, large_model=r.large_model, tokens=r.tokens,
                  cost_usd=r.cost, last_active=r.last_active)
        for r in rows
    ]


def messages(db: Session, days: int, limit: int, offset: int, user_id: int | None,
             status: MessageStatus | None, min_severity: Severity | None,
             masked_only: bool) -> tuple[list[AdminMessage], bool]:
    """The message log, newest first, with every field. Includes chats the user deleted."""
    query: Select = (
        select(Message, User.email, Conversation.deleted_at)
        .join(User, User.id == Message.user_id)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .where(Message.created_at >= since(days))
    )
    if user_id is not None:
        query = query.where(Message.user_id == user_id)
    if status is not None:
        query = query.where(Message.status == status)
    if min_severity is not None:
        allowed = SEVERITY_ORDER[SEVERITY_ORDER.index(min_severity):]
        query = query.where(Message.severity.in_(allowed))
    if masked_only:
        query = query.where(MASKED)
    rows = db.execute(query.order_by(Message.id.desc()).limit(limit + 1).offset(offset)).all()
    out = [
        AdminMessage(
            id=m.id, created_at=m.created_at, user_id=m.user_id, user_email=email,
            conversation_id=m.conversation_id, chat_deleted=deleted_at is not None,
            status=m.status.value, severity=m.severity.value, masked_prompt=m.masked_prompt,
            answer=m.answer, pii_types=m.pii_types, injection_score=m.injection_score,
            block_reason=m.block_reason, model=m.model, route_reason=m.route_reason,
            prompt_tokens=m.prompt_tokens, completion_tokens=m.completion_tokens,
            cost_usd=m.cost_usd, latency_ms=m.latency_ms,
        )
        for m, email, deleted_at in rows[:limit]
    ]
    return out, len(rows) > limit


def savings(db: Session, days: int) -> Savings:
    """Where the money goes, and what would cut it."""
    start = since(days)
    paid = and_(Message.created_at >= start, LARGE, Message.status != MessageStatus.ERROR)

    large_cost, large_in, large_out = db.execute(
        select(_sum0(Message.cost_usd), _sum0(Message.prompt_tokens), _sum0(Message.completion_tokens))
        .where(paid)
    ).one()

    # The router's reason, without the fallback note, so "short and simple; small model failed"
    # is grouped with "short and simple"
    reason = func.split_part(Message.route_reason, ";", 1).label("reason")
    by_reason = [
        ReasonCost(reason=r.reason or "unknown", messages=r.messages, cost_usd=r.cost)
        for r in db.execute(
            select(reason, func.count().label("messages"), _sum0(Message.cost_usd).label("cost"))
            .where(paid).group_by(reason).order_by(_sum0(Message.cost_usd).desc(), func.count().desc())
            .limit(10)
        )
    ]

    fallback_messages, fallback_cost = db.execute(
        select(func.count(), _sum0(Message.cost_usd))
        .where(paid, Message.route_reason.contains(FALLBACK_MARK))
    ).one()

    cheaper = cost_usd(CHEAPER_MODEL, int(large_in), int(large_out)) or Decimal(0)

    total_cost = db.scalar(select(_sum0(Message.cost_usd)).where(Message.created_at >= start)) or 0
    heavy = [
        HeavyUser(user_id=r.id, email=r.email, large_model_messages=r.messages, cost_usd=r.cost,
                  share_of_cost=round(float(r.cost) / float(total_cost), 3) if total_cost else 0.0)
        for r in db.execute(
            select(User.id, User.email, func.count().label("messages"), _sum0(Message.cost_usd).label("cost"))
            .join(User, User.id == Message.user_id)
            .where(paid).group_by(User.id, User.email)
            .order_by(_sum0(Message.cost_usd).desc()).limit(5)
        )
    ]

    blocked_before_model = db.scalar(select(func.count()).where(
        Message.created_at >= start, Message.status == MessageStatus.BLOCKED_INPUT)) or 0

    result = Savings(
        since=start, large_model_cost_usd=large_cost, by_route_reason=by_reason,
        fallback_messages=fallback_messages, fallback_cost_usd=fallback_cost,
        cheaper_model=CHEAPER_MODEL, cost_with_cheaper_model_usd=cheaper,
        heavy_users=heavy, blocked_before_model=blocked_before_model, tips=[],
    )
    result.tips = _tips(result)
    return result


def _tips(s: Savings) -> list[str]:
    """Plain-language advice, worked out from the numbers above."""
    tips: list[str] = []
    if s.large_model_cost_usd <= 0:
        return ["No paid model use in this period."]
    if s.by_route_reason:
        top = s.by_route_reason[0]
        share = top.cost_usd / s.large_model_cost_usd
        if share >= Decimal("0.3"):
            tips.append(f'The router rule "{top.reason}" causes {share:.0%} of the paid model cost. '
                        "Check whether those questions really need the large model.")
    if s.fallback_messages:
        times = "time" if s.fallback_messages == 1 else "times"
        tips.append(f"The small model failed {s.fallback_messages} {times}, so the paid model answered "
                    f"instead (${s.fallback_cost_usd}). Check the server logs for why.")
    saving = s.large_model_cost_usd - s.cost_with_cheaper_model_usd
    if saving > 0:
        tips.append(f"The same questions on {s.cheaper_model} would cost about ${saving:.4f} less. "
                    "Try it with GEMINI_MODEL if its answers are good enough.")
    if s.heavy_users and s.heavy_users[0].share_of_cost >= 0.5:
        u = s.heavy_users[0]
        tips.append(f"{u.email} causes {u.share_of_cost:.0%} of the cost. "
                    "Consider a lower daily limit for heavy users.")
    return tips


def _int(value) -> int | None:
    return int(value) if value is not None else None