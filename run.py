"""Entry point to launch NameArt Studio."""

from __future__ import annotations

from aiohttp import web

from backend.app import create_app
from backend.config import settings


def main() -> None:
    app = create_app()
    print(f"NameArt Studio running at http://{settings.host}:{settings.port}")
    web.run_app(app, host=settings.host, port=settings.port, print=None)


if __name__ == "__main__":
    main()
