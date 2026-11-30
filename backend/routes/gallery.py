"""Saved studio gallery endpoints."""

from __future__ import annotations

from aiohttp import web
from pydantic import ValidationError

from backend.keys import STORAGE_KEY
from backend.models import GalleryCreate
from backend.services.storage import StudioStorage


def register_gallery_routes(app: web.Application) -> None:
    app.router.add_get("/api/gallery", list_gallery)
    app.router.add_post("/api/gallery", create_gallery_item)
    app.router.add_get("/api/gallery/{item_id}/image", get_gallery_image)
    app.router.add_delete("/api/gallery/{item_id}", delete_gallery_item)


async def list_gallery(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    return web.json_response({"items": storage.list_gallery()})


async def create_gallery_item(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    try:
        body = await request.json()
        payload = GalleryCreate(**body)
        item = storage.save_gallery_item(payload)
    except (ValueError, ValidationError) as exc:
        return web.json_response({"error": f"Invalid gallery item: {exc}"}, status=422)

    return web.json_response({"item": item}, status=201)


async def get_gallery_image(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    path = storage.get_gallery_image_path(request.match_info["item_id"])
    if not path:
        return web.json_response({"error": "Artwork not found."}, status=404)
    return web.FileResponse(path)


async def delete_gallery_item(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    item_id = request.match_info["item_id"]
    if not storage.delete_gallery_item(item_id):
        return web.json_response({"error": "Artwork not found."}, status=404)
    return web.json_response({"deleted": item_id})
