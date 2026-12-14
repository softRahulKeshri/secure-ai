"""Request and response shapes for chat."""

from typing import Literal

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    conversation_id: int | None = None  # None starts a new chat
    message: str = Field(min_length=1, max_length=4000)
    model_preference: Literal["auto", "small", "large"] = "auto"  # auto: the router decides


class ChatResponse(BaseModel):
    status: Literal["answered", "blocked"]
    conversation_id: int
    message_id: int
    question: str                    # the question as stored and sent: personal details masked
    answer: str | None = None        # only when answered
    user_message: str | None = None  # why it was blocked, in plain words
    notices: list[str] = Field(default_factory=list)  # e.g. "We hid personal details (EMAIL)..."
    model: str | None = None         # which model answered