"""Studio presets CRUD endpoints."""

from __future__ import annotations

from aiohttp import web
from pydantic import ValidationError

from backend.keys import STORAGE_KEY
from backend.models import PresetCreate
from backend.services.storage import StudioStorage


def register_preset_routes(app: web.Application) -> None:
    app.router.add_get("/api/presets", list_presets)
    app.router.add_post("/api/presets", create_preset)
    app.router.add_delete("/api/presets/{preset_id}", delete_preset)


async def list_presets(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    return web.json_response({"presets": storage.list_presets()})


async def create_preset(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    try:
        body = await request.json()
        payload = PresetCreate(**body)
    except (ValueError, ValidationError) as exc:
        return web.json_response({"error": f"Invalid preset payload: {exc}"}, status=422)

    preset = storage.create_preset(payload)
    return web.json_response({"preset": preset}, status=201)


async def delete_preset(request: web.Request) -> web.Response:
    storage: StudioStorage = request.app[STORAGE_KEY]
    preset_id = request.match_info["preset_id"]
    if not storage.delete_preset(preset_id):
        return web.json_response({"error": "Preset not found."}, status=404)
    return web.json_response({"deleted": preset_id})
