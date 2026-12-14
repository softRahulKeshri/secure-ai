from datetime import datetime
from decimal import Decimal

from sqlalchemy import ARRAY, DateTime, Enum, Float, ForeignKey, Index, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import MessageStatus, Severity


def _enum(cls, name):
    return Enum(cls, name=name, native_enum=False, create_constraint=True,
                values_callable=lambda e: [m.value for m in e], length=20)


class Message(Base):
    """One question and its answer, plus everything the admin dashboard needs."""

    __tablename__ = "messages"
    __table_args__ = (
        Index("ix_messages_user_id_created_at", "user_id", "created_at"),
        Index("ix_messages_created_at", "created_at"),
        Index("ix_messages_conversation_id", "conversation_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE")
    )
    # Copied from the conversation so admin reports need no join
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    # What happened
    status: Mapped[MessageStatus] = mapped_column(_enum(MessageStatus, "message_status"))
    severity: Mapped[Severity] = mapped_column(_enum(Severity, "severity"), default=Severity.NONE)
    block_reason: Mapped[str | None] = mapped_column(String(200))  # for the admin, never the user

    # The text: only ever the masked question and the checked answer
    masked_prompt: Mapped[str] = mapped_column(Text)
    answer: Mapped[str | None] = mapped_column(Text)  # null when blocked or failed

    # Security checks
    pii_types: Mapped[list[str]] = mapped_column(ARRAY(String(40)), default=list)
    injection_score: Mapped[float | None] = mapped_column(Float)

    # Model, cost and speed
    model: Mapped[str | None] = mapped_column(String(60))  # null when blocked before the model
    route_reason: Mapped[str | None] = mapped_column(String(120))
    prompt_tokens: Mapped[int | None] = mapped_column(Integer)
    completion_tokens: Mapped[int | None] = mapped_column(Integer)
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    # Worked out when the answer arrives, at that day's price. Null: no model was called, or unknown price.
    cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    conversation: Mapped["Conversation"] = relationship(back_populates="messages")