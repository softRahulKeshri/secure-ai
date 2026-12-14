"""Password hashing, login tokens and one-time codes. Nothing here touches the database."""

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

# Argon2: slow on purpose, so stolen hashes are very expensive to crack
password_hasher = PasswordHash.recommended()

# Used when the email doesn't exist, so a wrong email takes as long as a wrong password
_DUMMY_HASH = password_hasher.hash("dummy-password-for-timing")


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    if password_hash is None:
        password_hasher.verify(password, _DUMMY_HASH)
        return False
    return password_hasher.verify(password, password_hash)


def create_access_token(user_id: int) -> tuple[str, int]:
    """Return a signed token for this user and how many seconds it lasts."""
    settings = get_settings()
    now = datetime.now(UTC)
    expires_in = settings.access_token_minutes * 60
    payload = {
        "sub": str(user_id),  # who the token belongs to
        "iat": now,           # issued at
        "exp": now + timedelta(seconds=expires_in),  # expires at
    }
    token = jwt.encode(payload, settings.jwt_secret.get_secret_value(),
                       algorithm=settings.jwt_algorithm)
    return token, expires_in


def decode_access_token(token: str) -> dict | None:
    """Return the token's contents, or None if it is fake, changed or expired."""
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.jwt_secret.get_secret_value(),
            algorithms=[settings.jwt_algorithm],  # never trust the algorithm named in the token
            options={"require": ["sub", "iat", "exp"]},
        )
    except jwt.InvalidTokenError:
        return None


def make_refresh_token() -> tuple[str, str]:
    """Return (the real token for the user, its hash for the database)."""
    token = secrets.token_urlsafe(32)  # 256 random bits: too many to guess
    return token, hash_refresh_token(token)


def hash_refresh_token(token: str) -> str:
    # A fast hash is fine here: the token is fully random, so there is nothing to guess
    return hashlib.sha256(token.encode()).hexdigest()


def make_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"  # 000000 to 999999


def hash_otp(email: str, code: str) -> str:
    """A keyed hash: without our secret, a leaked hash can't be checked against the 1 million codes."""
    key = get_settings().jwt_secret.get_secret_value().encode()
    return hmac.new(key, f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


def otp_matches(email: str, code: str, code_hash: str) -> bool:
    return hmac.compare_digest(hash_otp(email, code), code_hash)  # same time whatever the input