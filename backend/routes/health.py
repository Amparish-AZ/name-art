"""Health check endpoint."""

from __future__ import annotations

from aiohttp import web


def register_health_routes(app: web.Application) -> None:
    app.router.add_get("/api/health", health_check)


async def health_check(_request: web.Request) -> web.Response:
    return web.json_response({"status": "ok", "service": "nameart-studio"})
