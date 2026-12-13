"""System endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.db.session import get_db
from app.schemas.system import DatabaseHealthResponse, HealthResponse

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Is the app running? Used by the host and by you."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
    )


@router.get("/health/db", response_model=DatabaseHealthResponse)
def database_health(db: Session = Depends(get_db)) -> DatabaseHealthResponse:
    """Can the app reach the database? Runs the smallest possible query."""
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise AppError(503, "database_down", "The database is not reachable.") from exc
    return DatabaseHealthResponse(status="ok", database="reachable")