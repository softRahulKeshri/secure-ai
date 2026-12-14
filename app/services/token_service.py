"""Access + refresh tokens: issue on login, rotate on refresh, revoke on logout."""

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import create_access_token, hash_refresh_token, make_refresh_token
from app.models import RefreshToken, User

logger = logging.getLogger(__name__)


@dataclass
class TokenPair:
    access_token: str
    expires_in: int          # seconds
    refresh_token: str
    refresh_expires_in: int  # seconds


def issue_tokens(db: Session, user: User, family_id: str | None = None) -> TokenPair:
    """Make a new access token and a new refresh token. A new login starts a new family."""
    settings = get_settings()
    access_token, expires_in = create_access_token(user.id)
    refresh_token, token_hash = make_refresh_token()
    refresh_expires_in = settings.refresh_token_days * 86400
    db.add(RefreshToken(
        user_id=user.id,
        family_id=family_id or str(uuid.uuid4()),
        token_hash=token_hash,
        expires_at=datetime.now(UTC) + timedelta(seconds=refresh_expires_in),
    ))
    db.commit()
    return TokenPair(access_token, expires_in, refresh_token, refresh_expires_in)


def rotate(db: Session, refresh_token: str) -> tuple[User, TokenPair]:
    """Swap a refresh token for a fresh pair. Reusing an old one kills the whole family."""
    invalid = AppError(401, "not_logged_in", "Please log in again.")
    row = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(refresh_token))
        .with_for_update()  # lock the row: two refreshes at once can't both win
    )
    if row is None:
        raise invalid
    now = datetime.now(UTC)
    if row.revoked_at is not None:  # logged out, or killed by a password change
        raise invalid
    if row.used_at is not None:
        # Someone is replaying an already-swapped token: the real user and a thief both have it
        logger.warning("Refresh token reuse detected for user %s; revoking family", row.user_id)
        _revoke_family(db, row.family_id)
        db.commit()
        raise invalid
    user = db.get(User, row.user_id)
    if row.expires_at <= now or user is None or not user.is_active:
        raise invalid
    row.used_at = now
    return user, issue_tokens(db, user, family_id=row.family_id)  # commits both changes together


def revoke(db: Session, refresh_token: str) -> None:
    """Log out: kill this login's whole family. Unknown tokens are ignored."""
    row = db.scalar(select(RefreshToken).where(
        RefreshToken.token_hash == hash_refresh_token(refresh_token)))
    if row is not None:
        _revoke_family(db, row.family_id)
        db.commit()


def revoke_all_for_user(db: Session, user_id: int) -> None:
    """Log out everywhere (password change, reset, account disabled). The caller commits."""
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )


def _revoke_family(db: Session, family_id: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )