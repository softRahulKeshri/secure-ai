"""Serve the built React app from this same server, so the browser talks to one address (no CORS)."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse

from app.core.errors import AppError

# Vite puts a content hash in every file name under assets/, so those can be cached for a year.
# index.html must always be checked again, or users keep an old version after a deploy.
CACHE_FOREVER = {"Cache-Control": "public, max-age=31536000, immutable"}
CACHE_NEVER = {"Cache-Control": "no-cache"}


def serve_frontend(app: FastAPI, folder: Path) -> None:
    index = folder / "index.html"
    if not index.is_file():
        return  # API only: development with the Vite dev server, or the frontend isn't built yet
    root = folder.resolve()

    # HEAD too: Cloud Run, uptime checks and link previews ask for headers only, and would get 405
    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise AppError(404, "not_found", "Not Found")  # a wrong API path is never a page
        file = (root / path).resolve()
        if path and file.is_file() and file.is_relative_to(root):  # blocks ../ tricks
            return FileResponse(file, headers=CACHE_FOREVER if file.parent.name == "assets" else None)
        # Any other path is a page of the React app (e.g. /chat/12); the browser router shows it
        return FileResponse(index, headers=CACHE_NEVER)