"""Pydantic schemas for NameArt API requests and responses."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ProcessOptions(BaseModel):
    """Parameters controlling image-to-grid sampling."""

    format: Literal["720x1280", "800x800", "960x720"] = "720x1280"
    detail: int = Field(default=10, ge=6, le=22)
    zoom: float = Field(default=1.0, ge=1.0, le=3.0)
    focus: float = Field(default=0.4, ge=0.0, le=1.0)
    contrast: float = Field(default=1.8, ge=0.8, le=3.5)
    saturation: float = Field(default=1.4, ge=0.5, le=2.5)
    invert: bool = False


class ProcessResponse(BaseModel):
    """Processed luminance and RGB grid returned to the canvas engine."""

    width: int
    height: int
    cols: int
    rows: int
    lum: list[float]
    rgb: list[int]


class PresetCreate(BaseModel):
    """Payload to save a reusable style/motion preset."""

    name: str = Field(min_length=1, max_length=60)
    word: str = Field(default="AMPARISH", max_length=40)
    mode: Literal["mono", "color", "neon", "amber"] = "mono"
    format: Literal["720x1280", "800x800", "960x720"] = "720x1280"
    bg: str = Field(default="#000000", pattern=r"^#[0-9a-fA-F]{6}$")
    ink: str = Field(default="#ffffff", pattern=r"^#[0-9a-fA-F]{6}$")
    detail: int = Field(default=10, ge=6, le=22)
    contrast: int = Field(default=18, ge=8, le=35)
    sat: int = Field(default=14, ge=5, le=25)
    zoom: int = Field(default=10, ge=10, le=30)
    focus: int = Field(default=40, ge=0, le=100)
    invert: bool = False
    m_reveal: bool = True
    m_wave: bool = True
    m_shimmer: bool = True
    m_scan: bool = True
    m_touch: bool = True


class GalleryCreate(BaseModel):
    """Payload to save a rendered snapshot to the studio gallery."""

    title: str = Field(default="Untitled Portrait", min_length=1, max_length=80)
    word: str = Field(default="NAME", max_length=40)
    mode: str = Field(default="mono", max_length=20)
    format: str = Field(default="720x1280", max_length=20)
    image_data: str = Field(min_length=20)
