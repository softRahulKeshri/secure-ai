"""Entry point: builds the FastAPI app. Run with: uvicorn app.main:app --reload"""

import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from app.api import admin_analytics, admin_users, auth, chat, conversation, health
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import request_id_var, setup_logging

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger("app")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Code before "yield" runs once at start-up; code after it runs once at shutdown
    logger.info("Starting %s %s (%s)", settings.app_name, settings.app_version, settings.environment)
    yield
    logger.info("Shutting down")


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

    register_error_handlers(app)

    @app.middleware("http")
    async def request_id_and_timing(request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        token = request_id_var.set(request_id)
        start = time.perf_counter()
        try:
            response = await call_next(request)
            duration_ms = (time.perf_counter() - start) * 1000
            response.headers["X-Request-ID"] = request_id
            logger.info("%s %s -> %s in %.0f ms", request.method, request.url.path,
                        response.status_code, duration_ms)
            return response
        finally:
            request_id_var.reset(token)

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(admin_users.router)
    app.include_router(admin_analytics.router)
    app.include_router(chat.router)
    app.include_router(conversation.router)

    
    return app


app = create_app()