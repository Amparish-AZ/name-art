"""Application configuration and constants."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
DATA_DIR = BASE_DIR / "backend" / "data"
GALLERY_DIR = DATA_DIR / "gallery"
DB_PATH = DATA_DIR / "nameart.db"

ALLOWED_FORMATS: dict[str, tuple[int, int]] = {
    "720x1280": (720, 1280),
    "800x800": (800, 800),
    "960x720": (960, 720),
}

ALLOWED_MODES = ("mono", "color", "neon", "amber")


@dataclass(frozen=True)
class Settings:
    host: str = os.getenv("NAMEART_HOST", "0.0.0.0" if os.getenv("PORT") else "127.0.0.1")
    port: int = int(os.getenv("PORT") or os.getenv("NAMEART_PORT") or "8000")
    max_upload_bytes: int = 15 * 1024 * 1024  # 15 MB
    frontend_dir: Path = FRONTEND_DIR
    data_dir: Path = DATA_DIR
    gallery_dir: Path = GALLERY_DIR
    db_path: Path = DB_PATH


settings = Settings()
