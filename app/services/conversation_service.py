"""Chat history: list, read, rename and delete the user's own chats."""

from datetime import UTC, datetime

from ml.pii_detector import redact_pii
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import Conversation, Message, MessageStatus, User
from app.schemas.conversation import ConversationOut, MessageOut

MAX_MESSAGES = 200  # a chat page shows at most the latest 200 messages

# What the user sees for a message that has no answer. Never the real reason.
USER_TEXT = {
    MessageStatus.BLOCKED_INPUT: "This message was blocked by our safety checks.",
    MessageStatus.BLOCKED_OUTPUT: "The answer was blocked by our safety checks.",
    MessageStatus.ERROR: "The AI model did not answer this message.",
}
PUBLIC_STATUS = {
    MessageStatus.ANSWERED: "answered",
    MessageStatus.BLOCKED_INPUT: "blocked",
    MessageStatus.BLOCKED_OUTPUT: "blocked",
    MessageStatus.ERROR: "error",
}


def get_own_conversation(db: Session, user: User, conversation_id: int) -> Conversation:
    """The user's own, not deleted chat. Anything else looks exactly like a missing chat (404)."""
    conversation = db.scalar(select(Conversation).where(
        Conversation.id == conversation_id,
        Conversation.user_id == user.id,
        Conversation.deleted_at.is_(None),
    ))
    if conversation is None:
        raise AppError(404, "not_found", "Conversation not found.")
    return conversation


def list_conversations(db: Session, user: User, limit: int, offset: int) -> tuple[list[Conversation], bool]:
    """The user's chats, most recently used first. Asks for one extra row to know if there is more."""
    rows = db.scalars(
        select(Conversation)
        .where(Conversation.user_id == user.id, Conversation.deleted_at.is_(None))
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
        .limit(limit + 1)
        .offset(offset)
    ).all()
    return list(rows[:limit]), len(rows) > limit


def get_messages(db: Session, conversation: Conversation) -> list[MessageOut]:
    rows = db.scalars(
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.id.desc())
        .limit(MAX_MESSAGES)
    ).all()
    return [_to_out(m) for m in reversed(rows)]  # newest 200, shown oldest first


def rename(db: Session, conversation: Conversation, title: str) -> Conversation:
    conversation.title = redact_pii(title.strip())[:120]  # titles are stored too: mask them
    db.commit()
    return conversation


def delete(db: Session, conversation: Conversation) -> None:
    """Hide the chat from the user. The messages stay for the admin's security records."""
    conversation.deleted_at = datetime.now(UTC)
    db.commit()


def to_out(conversation: Conversation) -> ConversationOut:
    return ConversationOut.model_validate(conversation)


def _to_out(message: Message) -> MessageOut:
    return MessageOut(
        id=message.id,
        created_at=message.created_at,
        status=PUBLIC_STATUS[message.status],
        question=message.masked_prompt,
        answer=message.answer if message.status == MessageStatus.ANSWERED else None,
        user_message=USER_TEXT.get(message.status),
        model=message.model if message.status == MessageStatus.ANSWERED else None,
    )