"""Sign-up with an email code (OTP), for people on the invite list."""

import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import hash_otp, make_otp, otp_matches
from app.models import EmailOtp, User, UserRole
from app.services import user_service
from app.services.email_service import send_email

logger = logging.getLogger(__name__)

SIGNUP = "signup"


def request_code(db: Session, email: str) -> tuple[str, str] | None:
    """Make a code if this email may sign up. Returns (email, code) to send, or None.

    The API replies the same way either way, so nobody learns who is invited or registered.
    """
    settings = get_settings()
    email = user_service.normalize_email(email)
    now = datetime.now(UTC)

    if not settings.is_signup_allowed(email):
        logger.info("Sign-up code refused: not on the invite list")
        return None
    if user_service.get_user_by_email(db, email) is not None:
        logger.info("Sign-up code refused: already registered")
        return None

    recent = select(EmailOtp).where(EmailOtp.email == email, EmailOtp.purpose == SIGNUP)
    last = db.scalar(recent.order_by(EmailOtp.created_at.desc()).limit(1))
    if last and last.created_at > now - timedelta(seconds=settings.otp_resend_seconds):
        logger.info("Sign-up code refused: asked again too soon")
        return None
    sent_today = db.scalar(select(func.count()).select_from(
        recent.where(EmailOtp.created_at > now - timedelta(days=1)).subquery()))
    if sent_today >= settings.otp_daily_limit:
        logger.warning("Sign-up code refused: daily limit reached for one email")
        return None

    # Only the newest code works: retire any older unused ones
    db.execute(update(EmailOtp)
               .where(EmailOtp.email == email, EmailOtp.purpose == SIGNUP, EmailOtp.used_at.is_(None))
               .values(used_at=now))
    code = make_otp()
    db.add(EmailOtp(email=email, purpose=SIGNUP, code_hash=hash_otp(email, code),
                    expires_at=now + timedelta(minutes=settings.otp_ttl_minutes)))
    db.commit()
    return email, code


def verify_and_create(db: Session, email: str, code: str, full_name: str, password: str) -> User:
    """Check the code; if right, create the employee account."""
    settings = get_settings()
    email = user_service.normalize_email(email)
    wrong = AppError(400, "invalid_code", "The code is wrong or has expired. Ask for a new one.")
    now = datetime.now(UTC)

    otp = db.scalar(
        select(EmailOtp)
        .where(EmailOtp.email == email, EmailOtp.purpose == SIGNUP, EmailOtp.used_at.is_(None))
        .order_by(EmailOtp.created_at.desc())
        .limit(1)
        .with_for_update()  # two guesses at once can't both slip past the attempt limit
    )
    if otp is None or otp.expires_at <= now or otp.attempts >= settings.otp_max_attempts:
        raise wrong
    if not otp_matches(email, code, otp.code_hash):
        otp.attempts += 1
        db.commit()
        raise wrong

    otp.used_at = now  # single use, saved with the new account below
    if not settings.is_signup_allowed(email):  # the invite list may have changed meanwhile
        db.commit()
        raise wrong
    user, _ = user_service.create_user(db, email, full_name, UserRole.EMPLOYEE, password=password)
    return user


def send_code_email(email: str, code: str) -> None:
    minutes = get_settings().otp_ttl_minutes
    send_email(
        to=email,
        subject=f"Your AI Dome sign-up code: {code}",
        body=(f"Your AI Dome sign-up code is {code}\n\n"
              f"It expires in {minutes} minutes and works once.\n"
              "If you didn't ask for it, ignore this email.\n"),
    )