"""SQLite and filesystem persistence for studio presets and saved gallery works."""

from __future__ import annotations

import base64
import binascii
from contextlib import contextmanager
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from backend.models import GalleryCreate, PresetCreate

DEFAULT_PRESETS: list[dict[str, Any]] = [
    {
        "name": "Noir Monochrome",
        "word": "AMPARISH",
        "mode": "mono",
        "format": "720x1280",
        "bg": "#000000",
        "ink": "#ffffff",
        "detail": 10,
        "contrast": 20,
        "sat": 14,
        "zoom": 10,
        "focus": 40,
        "invert": False,
        "m_reveal": True,
        "m_wave": True,
        "m_shimmer": True,
        "m_scan": True,
        "m_touch": True,
    },
    {
        "name": "Gallery Paper (Inverted)",
        "word": "MONOLITH",
        "mode": "mono",
        "format": "800x800",
        "bg": "#ffffff",
        "ink": "#0a0a0a",
        "detail": 9,
        "contrast": 22,
        "sat": 10,
        "zoom": 10,
        "focus": 40,
        "invert": True,
        "m_reveal": True,
        "m_wave": True,
        "m_shimmer": False,
        "m_scan": False,
        "m_touch": True,
    },
    {
        "name": "Editorial Color",
        "word": "PORTRAIT",
        "mode": "color",
        "format": "720x1280",
        "bg": "#000000",
        "ink": "#ffffff",
        "detail": 10,
        "contrast": 18,
        "sat": 16,
        "zoom": 10,
        "focus": 40,
        "invert": False,
        "m_reveal": True,
        "m_wave": True,
        "m_shimmer": True,
        "m_scan": True,
        "m_touch": True,
    },
    {
        "name": "Phosphor Terminal",
        "word": "SIGNAL",
        "mode": "neon",
        "format": "960x720",
        "bg": "#000000",
        "ink": "#ffffff",
        "detail": 11,
        "contrast": 21,
        "sat": 14,
        "zoom": 10,
        "focus": 40,
        "invert": False,
        "m_reveal": True,
        "m_wave": False,
        "m_shimmer": True,
        "m_scan": True,
        "m_touch": True,
    },
]


class StudioStorage:
    """Thread-safe SQLite + local disk storage for presets and gallery snapshots."""

    def __init__(self, db_path: Path, gallery_dir: Path) -> None:
        self.db_path = db_path
        self.gallery_dir = gallery_dir

    def init(self) -> None:
        """Ensure directories, tables, and default presets exist."""
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.gallery_dir.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS presets (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    word TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    format TEXT NOT NULL,
                    bg TEXT NOT NULL,
                    ink TEXT NOT NULL,
                    detail INTEGER NOT NULL,
                    contrast INTEGER NOT NULL,
                    sat INTEGER NOT NULL,
                    zoom INTEGER NOT NULL,
                    focus INTEGER NOT NULL,
                    invert INTEGER NOT NULL,
                    m_reveal INTEGER NOT NULL,
                    m_wave INTEGER NOT NULL,
                    m_shimmer INTEGER NOT NULL,
                    m_scan INTEGER NOT NULL,
                    m_touch INTEGER NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS gallery (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    word TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    format TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            count = conn.execute("SELECT COUNT(*) FROM presets").fetchone()[0]
            if count == 0:
                for item in DEFAULT_PRESETS:
                    self._insert_preset(conn, PresetCreate(**item))

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    @staticmethod
    def _now_iso() -> str:
        return datetime.now(timezone.utc).isoformat()

    def _insert_preset(self, conn: sqlite3.Connection, data: PresetCreate) -> dict[str, Any]:
        preset_id = uuid.uuid4().hex[:12]
        created_at = self._now_iso()
        conn.execute(
            """
            INSERT INTO presets (
                id, name, word, mode, format, bg, ink, detail, contrast, sat,
                zoom, focus, invert, m_reveal, m_wave, m_shimmer, m_scan, m_touch, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                preset_id,
                data.name.strip(),
                data.word,
                data.mode,
                data.format,
                data.bg,
                data.ink,
                data.detail,
                data.contrast,
                data.sat,
                data.zoom,
                data.focus,
                int(data.invert),
                int(data.m_reveal),
                int(data.m_wave),
                int(data.m_shimmer),
                int(data.m_scan),
                int(data.m_touch),
                created_at,
            ),
        )
        row = conn.execute("SELECT * FROM presets WHERE id = ?", (preset_id,)).fetchone()
        return self._preset_row_to_dict(row)

    @staticmethod
    def _preset_row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        for key in ("invert", "m_reveal", "m_wave", "m_shimmer", "m_scan", "m_touch"):
            d[key] = bool(d[key])
        return d

    def list_presets(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM presets ORDER BY created_at ASC").fetchall()
            return [self._preset_row_to_dict(r) for r in rows]

    def create_preset(self, payload: PresetCreate) -> dict[str, Any]:
        with self._connect() as conn:
            return self._insert_preset(conn, payload)

    def delete_preset(self, preset_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM presets WHERE id = ?", (preset_id,))
            return cur.rowcount > 0

    def list_gallery(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM gallery ORDER BY created_at DESC").fetchall()
            items = []
            for row in rows:
                item = dict(row)
                item["image_url"] = f"/api/gallery/{item['id']}/image"
                items.append(item)
            return items

    def save_gallery_item(self, payload: GalleryCreate) -> dict[str, Any]:
        raw_data = payload.image_data
        if "," in raw_data and raw_data.startswith("data:image/"):
            raw_data = raw_data.split(",", 1)[1]
        try:
            image_bytes = base64.b64decode(raw_data, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError("Invalid base64 image data.") from exc

        if not image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("Gallery snapshots must be valid PNG images.")

        item_id = uuid.uuid4().hex[:12]
        filename = f"{item_id}.png"
        (self.gallery_dir / filename).write_bytes(image_bytes)
        created_at = self._now_iso()

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO gallery (id, title, word, mode, format, filename, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item_id,
                    payload.title.strip(),
                    payload.word,
                    payload.mode,
                    payload.format,
                    filename,
                    created_at,
                ),
            )
            row = conn.execute("SELECT * FROM gallery WHERE id = ?", (item_id,)).fetchone()
            item = dict(row)
            item["image_url"] = f"/api/gallery/{item['id']}/image"
            return item

    def get_gallery_image_path(self, item_id: str) -> Path | None:
        with self._connect() as conn:
            row = conn.execute("SELECT filename FROM gallery WHERE id = ?", (item_id,)).fetchone()
            if not row:
                return None
            path = (self.gallery_dir / row["filename"]).resolve()
            if not path.is_relative_to(self.gallery_dir.resolve()) or not path.exists():
                return None
            return path

    def delete_gallery_item(self, item_id: str) -> bool:
        with self._connect() as conn:
            row = conn.execute("SELECT filename FROM gallery WHERE id = ?", (item_id,)).fetchone()
            if not row:
                return False
            conn.execute("DELETE FROM gallery WHERE id = ?", (item_id,))
            path = (self.gallery_dir / row["filename"]).resolve()
            if path.is_relative_to(self.gallery_dir.resolve()) and path.exists():
                path.unlink()
            return True
