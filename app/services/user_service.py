"""Business rules for users. The API files call these; they never touch the database directly."""

import secrets
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import hash_password, verify_password
from app.models import User, UserRole
from app.services import token_service


def normalize_email(email: str) -> str:
    return email.strip().lower()


def make_temporary_password() -> str:
    return secrets.token_urlsafe(12)  # 16 random characters


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


def get_user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "not_found", "User not found.")
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    """Check the email and password. The same error for every failure, so attackers learn nothing."""
    user = get_user_by_email(db, email)
    password_ok = verify_password(password, user.password_hash if user else None)
    if user is None or not password_ok or not user.is_active:
        raise AppError(401, "invalid_credentials", "Wrong email or password.")
    user.last_login_at = datetime.now(UTC)
    db.commit()
    return user


def create_user(db: Session, email: str, full_name: str, role: UserRole,
                password: str | None = None) -> tuple[User, str]:
    """Create a user. Without a password, make a temporary one they must change."""
    plain_password = password or make_temporary_password()
    user = User(
        email=normalize_email(email),
        full_name=full_name.strip(),
        role=role,
        password_hash=hash_password(plain_password),
        must_change_password=password is None,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # the database's unique rule caught a duplicate email
        db.rollback()
        raise AppError(409, "email_exists", "A user with this email already exists.") from None
    return user, plain_password


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise AppError(400, "wrong_password", "Your current password is wrong.")
    if current_password == new_password:
        raise AppError(400, "same_password", "The new password must be different.")
    _set_password(db, user, new_password, must_change=False)
    db.commit()


def reset_password(db: Session, user: User) -> str:
    """Admin action: give the user a new temporary password."""
    temporary = make_temporary_password()
    _set_password(db, user, temporary, must_change=True)
    db.commit()
    return temporary


def update_user(db: Session, admin: User, user: User, full_name: str | None,
                role: UserRole | None, is_active: bool | None) -> User:
    if user.id == admin.id and (is_active is False or role == UserRole.EMPLOYEE):
        raise AppError(400, "cannot_change_self", "You cannot disable or demote your own account.")
    if full_name is not None:
        user.full_name = full_name.strip()
    if role is not None:
        user.role = role
    if is_active is not None:
        user.is_active = is_active
        if not is_active:
            token_service.revoke_all_for_user(db, user.id)
    db.commit()
    return user


def list_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.created_at.desc())))


def _set_password(db: Session, user: User, new_password: str, must_change: bool) -> None:
    user.password_hash = hash_password(new_password)
    user.must_change_password = must_change
    user.password_changed_at = datetime.now(UTC)  # older access tokens stop working
    token_service.revoke_all_for_user(db, user.id)  # and every refresh token