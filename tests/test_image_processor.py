"""Unit tests for backend image processing service."""

from __future__ import annotations

import io
import unittest

from PIL import Image

from backend.models import ProcessOptions
from backend.services.image_processor import ImageProcessingError, process_portrait_bytes


def make_png_bytes(width: int = 120, height: int = 160, color: tuple[int, int, int] = (200, 100, 50)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="PNG")
    return buf.getvalue()


class ImageProcessorTests(unittest.TestCase):
    def test_grid_dimensions_and_luminance(self) -> None:
        raw = make_png_bytes(100, 100, (255, 255, 255))
        res = process_portrait_bytes(
            raw,
            ProcessOptions(format="800x800", detail=10, contrast=1.0, saturation=1.0, invert=False),
        )
        self.assertEqual(res["width"], 800)
        self.assertEqual(res["height"], 800)
        self.assertEqual(res["cols"], 80)
        self.assertEqual(res["rows"], 53)
        self.assertEqual(len(res["lum"]), 80 * 53)
        self.assertEqual(len(res["rgb"]), 80 * 53 * 3)
        self.assertTrue(all(abs(v - 1.0) < 1e-4 for v in res["lum"]))

    def test_invert_flips_luminance(self) -> None:
        raw = make_png_bytes(80, 80, (255, 255, 255))
        res = process_portrait_bytes(
            raw,
            ProcessOptions(format="800x800", detail=20, invert=True),
        )
        self.assertTrue(all(abs(v - 0.0) < 1e-4 for v in res["lum"]))

    def test_invalid_bytes_raises_error(self) -> None:
        with self.assertRaises(ImageProcessingError):
            process_portrait_bytes(b"not-an-image", ProcessOptions())


if __name__ == "__main__":
    unittest.main()
