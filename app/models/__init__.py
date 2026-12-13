"""Import every table here, so Alembic and SQLAlchemy can see all of them."""

from app.models.conversation import Conversation
from app.models.enums import MessageStatus, Severity, UserRole
from app.models.message import Message
from app.models.user import User

__all__ = ["Conversation", "Message", "MessageStatus", "Severity", "User", "UserRole"]