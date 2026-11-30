"""Typed aiohttp application keys."""

from __future__ import annotations

from aiohttp import web

from backend.services.storage import StudioStorage

STORAGE_KEY: web.AppKey[StudioStorage] = web.AppKey("storage", StudioStorage)
