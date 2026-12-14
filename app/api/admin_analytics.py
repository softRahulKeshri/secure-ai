"""Admin only: usage, security and cost reports."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import AdminUser, DbSession
from app.models import MessageStatus, Severity
from app.schemas.analytics import AdminMessageList, Overview, Savings, UserUsageList
from app.services import analytics_service as analytics

router = APIRouter(prefix="/admin", tags=["admin: analytics"])

Days = Annotated[int, Query(ge=1, le=365, description="How many days back")]


@router.get("/analytics/overview", response_model=Overview)
def overview(admin: AdminUser, db: DbSession, days: Days = 30) -> Overview:
    """Totals, model mix and a day-by-day series."""
    return analytics.overview(db, days)


@router.get("/analytics/users", response_model=UserUsageList)
def users(admin: AdminUser, db: DbSession, days: Days = 30) -> UserUsageList:
    """Usage per user, most expensive first."""
    return UserUsageList(since=analytics.since(days), users=analytics.users(db, days))


@router.get("/analytics/savings", response_model=Savings)
def savings(admin: AdminUser, db: DbSession, days: Days = 30) -> Savings:
    """Where the model money goes, and what would cut it."""
    return analytics.savings(db, days)


@router.get("/messages", response_model=AdminMessageList)
def messages(
    admin: AdminUser,
    db: DbSession,
    days: Days = 30,
    user_id: int | None = None,
    status: MessageStatus | None = None,
    min_severity: Severity | None = None,
    masked_only: bool = False,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
) -> AdminMessageList:
    """Every message with its checks, newest first. Filter by user, status, severity or masking."""
    rows, has_more = analytics.messages(db, days, limit, offset, user_id, status, min_severity, masked_only)
    return AdminMessageList(messages=rows, has_more=has_more)