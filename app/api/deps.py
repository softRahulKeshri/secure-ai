"""Shared dependencies: the database session and "who is calling?"."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import User, UserRole
from app.services import rate_limit_service as limits

# Reads "Authorization: Bearer <token>" and powers Swagger's Authorize button
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]


def _not_logged_in() -> AppError:
    return AppError(401, "not_logged_in", "Please log in again.", headers={"WWW-Authenticate": "Bearer"})


def get_logged_in_user(token: Annotated[str | None, Depends(oauth2_scheme)], db: DbSession) -> User:
    """Any valid, active user, even one who still has to change their password."""
    payload = decode_access_token(token) if token else None
    if payload is None:
        raise _not_logged_in()
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise _not_logged_in()
    # A token from before the last password change is no longer valid
    issued_at = datetime.fromtimestamp(payload["iat"], UTC)
    if issued_at < user.password_changed_at.replace(microsecond=0):
        raise _not_logged_in()
    return user


def get_current_user(user: Annotated[User, Depends(get_logged_in_user)]) -> User:
    """A user who may use the app: logged in AND has set their own password."""
    if user.must_change_password:
        raise AppError(403, "password_change_required", "Please change your password first.")
    return user


def get_admin_user(user: Annotated[User, Depends(get_current_user)]) -> User:
    if user.role != UserRole.ADMIN:
        raise AppError(403, "not_allowed", "Only admins can do this.")
    return user


LoggedInUser = Annotated[User, Depends(get_logged_in_user)]
CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(get_admin_user)]


def client_ip(request: Request) -> str:
    """The caller's address, used for the sign-in and sign-up limits.

    On Cloud Run every request arrives from Google's front end, so the connection address is
    Google's. Google appends the real caller to X-Forwarded-For, so we take the LAST entry: the
    entries before it come from the caller and can be faked to dodge the limits.
    """
    if get_settings().trust_proxy:
        forwarded = request.headers.get("x-forwarded-for", "")
        last = forwarded.rsplit(",", 1)[-1].strip()
        if last:
            return last
    return request.client.host if request.client else "unknown"


def get_chat_user(user: CurrentUser, db: DbSession) -> User:
    """A user who may chat now: not paused for attacks, and under the per-minute and per-day limits."""
    who = str(user.id)
    limits.check(db, limits.chat_blocked(), who)
    limits.hit(db, limits.chat_minute(), who)
    limits.hit(db, limits.chat_day(), who)
    return user


ChatUser = Annotated[User, Depends(get_chat_user)]
ClientIp = Annotated[str, Depends(client_ip)]
