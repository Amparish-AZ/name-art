"""Portrait image processing API route."""

from __future__ import annotations

import asyncio

from aiohttp import web
from pydantic import ValidationError

from backend.models import ProcessOptions
from backend.services.image_processor import ImageProcessingError, process_portrait_bytes


def register_process_routes(app: web.Application) -> None:
    app.router.add_post("/api/process", process_image)


async def process_image(request: web.Request) -> web.Response:
    """Accept multipart image + options and return sampled luminance/RGB matrix."""
    if not request.content_type.startswith("multipart/"):
        return web.json_response(
            {"error": "Expected multipart/form-data payload."}, status=400
        )

    reader = await request.multipart()
    raw_bytes: bytes | None = None
    fields: dict[str, str] = {}

    while True:
        part = await reader.next()
        if part is None:
            break
        if part.name == "image":
            raw_bytes = await part.read(decode=False)
        elif part.name:
            fields[part.name] = await part.text()

    if raw_bytes is None:
        return web.json_response({"error": "Missing 'image' field."}, status=400)

    try:
        options = ProcessOptions(
            format=fields.get("format", "720x1280"),
            detail=int(fields.get("detail", 10)),
            zoom=float(fields.get("zoom", 1.0)),
            focus=float(fields.get("focus", 0.4)),
            contrast=float(fields.get("contrast", 1.8)),
            saturation=float(fields.get("saturation", 1.4)),
            invert=fields.get("invert", "false").lower() in ("true", "1", "yes"),
        )
    except (ValueError, ValidationError) as exc:
        return web.json_response({"error": f"Invalid options: {exc}"}, status=422)

    try:
        result = await asyncio.to_thread(process_portrait_bytes, raw_bytes, options)
    except ImageProcessingError as exc:
        return web.json_response({"error": str(exc)}, status=400)

    return web.json_response(result)
