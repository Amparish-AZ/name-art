"""Integration tests for NameArt Studio aiohttp API routes."""

from __future__ import annotations

import base64
import io
import tempfile
import unittest
from pathlib import Path

from aiohttp import FormData
from aiohttp.test_utils import TestClient, TestServer
from PIL import Image

from backend.app import create_app


def make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (180, 180, 180)).save(buf, format="PNG")
    return buf.getvalue()


class ApiIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        root = Path(self._tmpdir.name)
        self.app = create_app(
            db_path=root / "test.db",
            gallery_dir=root / "gallery",
        )
        self.client = TestClient(TestServer(self.app))
        await self.client.start_server()

    async def asyncTearDown(self) -> None:
        await self.client.close()
        self._tmpdir.cleanup()

    async def test_health_and_frontend_index(self) -> None:
        resp = await self.client.get("/api/health")
        self.assertEqual(resp.status, 200)
        body = await resp.json()
        self.assertEqual(body["status"], "ok")

        index_resp = await self.client.get("/")
        self.assertEqual(index_resp.status, 200)
        html = await index_resp.text()
        self.assertIn("NameArt", html)
        self.assertIn("Amparish S", html)
        self.assertIn("application/ld+json", html)

        robots_resp = await self.client.get("/robots.txt")
        self.assertEqual(robots_resp.status, 200)
        self.assertIn("https://name-art.pages.dev/sitemap.xml", await robots_resp.text())

        sitemap_resp = await self.client.get("/sitemap.xml")
        self.assertEqual(sitemap_resp.status, 200)
        self.assertIn("https://name-art.pages.dev/", await sitemap_resp.text())

    async def test_process_endpoint(self) -> None:
        form = FormData()
        form.add_field("image", make_png_bytes(), filename="face.png", content_type="image/png")
        form.add_field("format", "720x1280")
        form.add_field("detail", "12")
        form.add_field("zoom", "1.0")
        form.add_field("focus", "0.4")
        form.add_field("contrast", "1.8")
        form.add_field("saturation", "1.4")
        form.add_field("invert", "false")

        resp = await self.client.post("/api/process", data=form)
        self.assertEqual(resp.status, 200)
        data = await resp.json()
        self.assertEqual(data["width"], 720)
        self.assertEqual(data["height"], 1280)
        self.assertEqual(data["cols"], 60)
        self.assertEqual(data["rows"], 71)
        self.assertEqual(len(data["lum"]), 60 * 71)

    async def test_presets_crud(self) -> None:
        list_resp = await self.client.get("/api/presets")
        self.assertEqual(list_resp.status, 200)
        initial = (await list_resp.json())["presets"]
        self.assertGreaterEqual(len(initial), 4)

        create_resp = await self.client.post(
            "/api/presets",
            json={"name": "Custom Noir", "word": "STUDIO", "mode": "mono"},
        )
        self.assertEqual(create_resp.status, 201)
        created = (await create_resp.json())["preset"]
        self.assertEqual(created["name"], "Custom Noir")

        del_resp = await self.client.delete(f"/api/presets/{created['id']}")
        self.assertEqual(del_resp.status, 200)

    async def test_gallery_crud(self) -> None:
        png_b64 = base64.b64encode(make_png_bytes()).decode("ascii")
        create_resp = await self.client.post(
            "/api/gallery",
            json={
                "title": "Test Portrait",
                "word": "AMPARISH",
                "mode": "mono",
                "format": "720x1280",
                "image_data": f"data:image/png;base64,{png_b64}",
            },
        )
        self.assertEqual(create_resp.status, 201)
        item = (await create_resp.json())["item"]

        img_resp = await self.client.get(item["image_url"])
        self.assertEqual(img_resp.status, 200)
        self.assertEqual(img_resp.content_type, "image/png")

        list_resp = await self.client.get("/api/gallery")
        self.assertEqual(len((await list_resp.json())["items"]), 1)

        del_resp = await self.client.delete(f"/api/gallery/{item['id']}")
        self.assertEqual(del_resp.status, 200)


if __name__ == "__main__":
    unittest.main()
