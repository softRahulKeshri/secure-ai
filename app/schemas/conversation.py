"""Response shapes for chat history."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationListResponse(BaseModel):
    conversations: list[ConversationOut]
    has_more: bool  # true: ask again with a bigger offset for the next page


class MessageOut(BaseModel):
    """One question and what the user saw. Scores and block reasons are for the admin only."""

    id: int
    created_at: datetime
    status: Literal["answered", "blocked", "error"]
    question: str          # masked, exactly as it was sent to the model
    answer: str | None     # only when answered
    user_message: str | None = None  # what the user saw instead of an answer
    model: str | None = None


class ConversationDetail(BaseModel):
    conversation: ConversationOut
    messages: list[MessageOut]  # oldest first


class RenameRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)