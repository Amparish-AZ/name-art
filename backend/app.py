"""aiohttp application factory for NameArt Studio."""

from __future__ import annotations

from pathlib import Path

from aiohttp import web

from backend.config import settings
from backend.keys import STORAGE_KEY
from backend.routes.gallery import register_gallery_routes
from backend.routes.health import register_health_routes
from backend.routes.presets import register_preset_routes
from backend.routes.process import register_process_routes
from backend.services.storage import StudioStorage


@web.middleware
async def no_cache_static_middleware(
    request: web.Request, handler: web.Handler
) -> web.StreamResponse:
    response = await handler(request)
    if request.path == "/" or request.path.endswith((".js", ".css", ".html")):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


def create_app(
    *,
    db_path: Path | None = None,
    gallery_dir: Path | None = None,
    frontend_dir: Path | None = None,
) -> web.Application:
    """Create and configure the aiohttp web application."""
    app = web.Application(
        client_max_size=settings.max_upload_bytes,
        middlewares=[no_cache_static_middleware],
    )

    storage = StudioStorage(
        db_path=db_path or settings.db_path,
        gallery_dir=gallery_dir or settings.gallery_dir,
    )
    storage.init()
    app[STORAGE_KEY] = storage

    register_health_routes(app)
    register_process_routes(app)
    register_preset_routes(app)
    register_gallery_routes(app)

    static_root = frontend_dir or settings.frontend_dir

    async def serve_index(_request: web.Request) -> web.FileResponse:
        return web.FileResponse(static_root / "index.html")

    def make_static_handler(path: Path) -> web.Handler:
        async def _serve(_req: web.Request) -> web.FileResponse:
            return web.FileResponse(path)

        return _serve

    app.router.add_get("/", serve_index)
    for asset_name in ("robots.txt", "sitemap.xml", "favicon.svg", "og-image.png"):
        asset_path = static_root / asset_name
        if asset_path.exists():
            app.router.add_get(f"/{asset_name}", make_static_handler(asset_path))
    if static_root.exists():
        app.router.add_static("/css", static_root / "css", show_index=False)
        app.router.add_static("/js", static_root / "js", show_index=False)

    return app
