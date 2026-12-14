"""Chat: one endpoint, the whole security pipeline behind it."""

from fastapi import APIRouter

from app.api.deps import ChatUser, DbSession
from app.schemas.chat import ChatRequest, ChatResponse
from app.services import chat_service

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
def send_message(body: ChatRequest, user: ChatUser, db: DbSession) -> ChatResponse:
    """Send a question. Leave conversation_id empty to start a new chat."""
    return chat_service.handle_message(db, user, body.message, body.conversation_id,
                                       body.model_preference)