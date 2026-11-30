"""Server-side image sampling and luminance/color matrix extraction."""

from __future__ import annotations

import io
from typing import Any

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from backend.config import ALLOWED_FORMATS
from backend.models import ProcessOptions


class ImageProcessingError(ValueError):
    """Raised when an uploaded image cannot be decoded or processed."""


def process_portrait_bytes(raw_bytes: bytes, options: ProcessOptions) -> dict[str, Any]:
    """Decode an image and sample it into a character-grid luminance & RGB matrix."""
    if not raw_bytes:
        raise ImageProcessingError("Empty image payload.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            img = ImageOps.exif_transpose(opened).convert("RGB")
    except (UnidentifiedImageError, OSError) as exc:
        raise ImageProcessingError("Unsupported or corrupted image file.") from exc

    width, height = ALLOWED_FORMATS[options.format]
    cw = options.detail
    ch = cw * 1.5
    cols = max(1, int(width // cw))
    rows = max(1, int(height // ch))

    img_w, img_h = img.size
    target_aspect = width / height
    sw = float(img_w)
    sh = sw / target_aspect
    if sh > img_h:
        sh = float(img_h)
        sw = sh * target_aspect

    sw /= options.zoom
    sh /= options.zoom
    sx = (img_w - sw) / 2.0
    sy = (img_h - sh) * options.focus

    cropped = img.crop((sx, sy, sx + sw, sy + sh))
    sampled = cropped.resize((cols, rows), Image.Resampling.BILINEAR)

    arr = np.asarray(sampled, dtype=np.float32)
    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]

    gray = 0.299 * r + 0.587 * g + 0.114 * b
    lum = np.clip((gray / 255.0 - 0.5) * options.contrast + 0.5, 0.0, 1.0)
    if options.invert:
        lum = 1.0 - lum

    boosted = np.clip(
        gray[:, :, None] + (arr - gray[:, :, None]) * options.saturation,
        0.0,
        255.0,
    ).astype(np.uint8)

    return {
        "width": width,
        "height": height,
        "cols": cols,
        "rows": rows,
        "lum": [round(float(v), 4) for v in lum.ravel()],
        "rgb": boosted.ravel().tolist(),
    }
