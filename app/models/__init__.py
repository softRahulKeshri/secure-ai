"""Import every table here, so Alembic and SQLAlchemy can see all of them."""

from app.models.rate_limit import RateLimitCounter
from app.models.conversation import Conversation
from app.models.email_otp import EmailOtp
from app.models.enums import MessageStatus, Severity, UserRole
from app.models.message import Message
from app.models.refresh_token import RefreshToken
from app.models.user import User

__all__ = [
    "Conversation", "EmailOtp", "Message", "MessageStatus", "RefreshToken",
    "Severity", "User", "UserRole", "RateLimitCounter"
]