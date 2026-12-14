"""Entry point: builds the FastAPI app. Run with: uvicorn app.main:app --reload"""

import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request

from app.api import admin_analytics, admin_users, auth, chat, conversation, health
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.frontend import serve_frontend
from app.core.logging import request_id_var, setup_logging

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger("app")

# Sent with every response. The web app loads only its own files and calls only its own API, so
# the policy can be strict: no outside scripts, no framing by other sites. 'unsafe-inline' for
# styles only, because Fluent writes its CSS into <style> tags at runtime.
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; "
        "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
# Production is HTTPS only (Cloud Run), so tell browsers never to try plain HTTP for a year
HSTS = "max-age=31536000; includeSubDomains"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Code before "yield" runs once at start-up; code after it runs once at shutdown
    logger.info("Starting %s %s (%s)", settings.app_name, settings.app_version, settings.environment)
    yield
    logger.info("Shutting down")


def create_app() -> FastAPI:
    # The API docs are for development: in production they would hand anyone a map of every route
    production = settings.environment == "production"
    app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan,
                  docs_url=None if production else "/api/docs", redoc_url=None,
                  openapi_url=None if production else "/api/openapi.json")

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
            response.headers.update(SECURITY_HEADERS)
            if production:
                response.headers["Strict-Transport-Security"] = HSTS
            logger.info("%s %s -> %s in %.0f ms", request.method, request.url.path,
                        response.status_code, duration_ms)
            return response
        finally:
            request_id_var.reset(token)

    # Every API route starts with /api, so the web pages can own every other path
    api = APIRouter(prefix="/api")
    for module in (health, auth, admin_users, admin_analytics, chat, conversation):
        api.include_router(module.router)
    app.include_router(api)

    serve_frontend(app, settings.frontend_dir)  # last: it answers every path the API didn't
    return app


app = create_app()