"""The chat pipeline: check the question, pick a model, ask it, check the answer, save."""

import logging
import time
from datetime import UTC, datetime

from ml.model_router import LARGE_MODEL, SMALL_MODEL, route

from ml.output_guard import guard, make_canary
from ml.pii_detector import redact_pii
from ml.policy import screen
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import Conversation, Message, MessageStatus, Severity, User
from app.providers.base import ProviderResult
from app.providers.registry import get_provider
from app.schemas.chat import ChatResponse
from app.services import rate_limit_service as limits
from app.services.conversation_service import get_own_conversation
from app.services.pricing import cost_usd
from app.services.prompts import build_system_prompt

logger = logging.getLogger(__name__)

TITLE_CHARS = 60


def handle_message(db: Session, user: User, text: str, conversation_id: int | None,
                   preference: str = "auto") -> ChatResponse:
    started = time.perf_counter()

    # 1. Find the chat. Someone else's chat looks exactly like a missing one (404).
    conversation = get_own_conversation(db, user, conversation_id) if conversation_id else None
    history = _recent_turns(db, conversation) if conversation else []

    # 2. Check the question: mask personal data, score injection, decide
    decision = screen(text)
    masked_prompt = decision["masked_text"] or _mask_for_storage(text)
    if conversation is None:
        conversation = Conversation(user_id=user.id, title=masked_prompt[:TITLE_CHARS])
    message = Message(
        conversation=conversation,
        user_id=user.id,
        masked_prompt=masked_prompt,
        pii_types=decision["pii_types"],
        injection_score=decision["injection_score"],
        severity=Severity(decision["severity"]),
    )

    if decision["action"] != "allow":
        message.status = MessageStatus.BLOCKED_INPUT
        message.block_reason = _reason(decision["log_reasons"])
        _save(db, message, started)
        logger.info("Question blocked: %s", message.block_reason)
        limits.record(db, limits.chat_blocked(), str(user.id))  # too many: the user is paused
        return ChatResponse(status="blocked", conversation_id=conversation.id, message_id=message.id,
                            question=masked_prompt, user_message=decision["user_message"])

    # 3. Pick the model, from the masked text only
    message.model, message.route_reason = _pick_model(masked_prompt, preference)

    # Give the database connection back while the model thinks (it can take seconds)
    db.commit()

    # 4. Ask the model, with a fresh secret marker (canary) hidden in the system prompt
    canary = make_canary()
    system_prompt = build_system_prompt(canary)
    turns = history + [{"role": "user", "content": masked_prompt}]
    try:
        result = _ask_model(message, system_prompt, turns)
    except Exception as exc:  # fail closed: record it, show a friendly error
        message.status = MessageStatus.ERROR
        message.block_reason = _reason([f"model error: {type(exc).__name__}"])
        _save(db, message, started)
        logger.exception("Model %s failed", message.model)
        raise AppError(503, "model_unavailable",
                       "The AI model is not answering right now. Please try again.") from None
    message.model = result.model  # the exact model that answered (prices differ)
    message.prompt_tokens = result.prompt_tokens
    message.completion_tokens = result.completion_tokens
    message.cost_usd = cost_usd(result.model, result.prompt_tokens, result.completion_tokens)

    # 5. Check the answer before anyone sees it
    checked = guard(result.text, system_prompt=system_prompt, canary=canary)
    if checked["action"] != "allow":
        message.status = MessageStatus.BLOCKED_OUTPUT
        message.severity = Severity.HIGH
        message.block_reason = _reason(checked["log_reasons"])
        _save(db, message, started)
        logger.warning("Answer blocked: %s", message.block_reason)
        return ChatResponse(status="blocked", conversation_id=conversation.id, message_id=message.id,
                            question=masked_prompt, user_message=checked["user_message"],
                            model=message.model)

    # 6. Save and answer
    message.status = MessageStatus.ANSWERED
    message.answer = checked["safe_text"]
    if checked["log_reasons"]:  # the guard cleaned something: keep the worse severity
        message.severity = max(message.severity, Severity(checked["severity"]), key=_rank)
        message.block_reason = _reason(checked["log_reasons"])
    _save(db, message, started)
    return ChatResponse(status="answered", conversation_id=conversation.id, message_id=message.id,
                        question=masked_prompt, answer=message.answer,
                        notices=decision["notices"] + checked["notices"], model=message.model)


def _pick_model(masked_prompt: str, preference: str) -> tuple[str, str]:
    """The user's choice beats the router; the small-model switch beats both. Returns (model, reason)."""
    if preference == "large":
        model, reason = LARGE_MODEL, "user chose large"
    elif preference == "small":
        model, reason = SMALL_MODEL, "user chose small"
    else:
        model, reason = route(masked_prompt)
    if model == SMALL_MODEL and not get_settings().small_model_enabled:
        return LARGE_MODEL, "small model switched off"
    return model, reason


def _ask_model(message: Message, system_prompt: str, turns: list[dict[str, str]]) -> ProviderResult:
    """Ask the chosen model. If the small one fails, Gemini answers instead (the text is already checked)."""
    try:
        return get_provider(message.model).generate(system_prompt, turns)
    except Exception:
        if message.model != SMALL_MODEL:
            raise
        logger.exception("Small model failed; falling back to %s", LARGE_MODEL)
        message.model = LARGE_MODEL
        message.route_reason = f"{message.route_reason}; small model failed"[:120]
        return get_provider(LARGE_MODEL).generate(system_prompt, turns)



def _recent_turns(db: Session, conversation: Conversation) -> list[dict[str, str]]:
    """The last few answered questions, oldest first, so the model can follow the chat."""
    limit = get_settings().chat_history_turns
    if limit == 0:
        return []
    rows = db.scalars(
        select(Message)
        .where(Message.conversation_id == conversation.id, Message.status == MessageStatus.ANSWERED)
        .order_by(Message.id.desc())
        .limit(limit)
    ).all()
    history: list[dict[str, str]] = []
    for row in reversed(rows):
        history.append({"role": "user", "content": row.masked_prompt})
        history.append({"role": "assistant", "content": row.answer or ""})
    return history


def _mask_for_storage(text: str) -> str:
    """A blocked question is still stored masked. If even masking fails, store nothing readable."""
    try:
        return redact_pii(text)
    except Exception:
        return "[hidden: could not be checked]"


def _rank(severity: Severity) -> int:
    return list(Severity).index(severity)  # none < low < medium < high


def _reason(reasons: list[str]) -> str | None:
    return "; ".join(reasons)[:200] or None


def _save(db: Session, message: Message, started: float) -> None:
    """Save the message (and a new chat) in one commit, and move the chat to the top of the list."""
    message.latency_ms = int((time.perf_counter() - started) * 1000)
    message.conversation.updated_at = datetime.now(UTC)
    db.add(message)
    db.commit()