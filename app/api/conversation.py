"""Chat history: the logged-in user's own chats only."""

from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.conversation import (
    ConversationDetail,
    ConversationListResponse,
    ConversationOut,
    RenameRequest,
)
from app.services import conversation_service as service

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.get("", response_model=ConversationListResponse)
def list_conversations(
    user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=10_000)] = 0,
) -> ConversationListResponse:
    """My chats, most recently used first, one page at a time."""
    rows, has_more = service.list_conversations(db, user, limit, offset)
    return ConversationListResponse(conversations=[service.to_out(c) for c in rows], has_more=has_more)


@router.get("/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: int, user: CurrentUser, db: DbSession) -> ConversationDetail:
    """One chat with its messages, oldest first."""
    conversation = service.get_own_conversation(db, user, conversation_id)
    return ConversationDetail(conversation=service.to_out(conversation),
                              messages=service.get_messages(db, conversation))


@router.patch("/{conversation_id}", response_model=ConversationOut)
def rename_conversation(conversation_id: int, body: RenameRequest, user: CurrentUser,
                        db: DbSession) -> ConversationOut:
    conversation = service.get_own_conversation(db, user, conversation_id)
    return service.to_out(service.rename(db, conversation, body.title))


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(conversation_id: int, user: CurrentUser, db: DbSession) -> None:
    conversation = service.get_own_conversation(db, user, conversation_id)
    service.delete(db, conversation)