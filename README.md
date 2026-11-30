# NameArt

Monochrome typographic portrait engine with a modular **Frontend + Backend** architecture, responsive laptop and mobile navigation, and real-time canvas animation/video export.

- **Live App (Cloudflare Pages):** https://name-art.pages.dev/
- **GitHub Pages Mirror:** https://amparish-az.github.io/name-art/
- **Author:** Amparish S ([GitHub](https://github.com/Amparish-AZ) · [LinkedIn](https://www.linkedin.com/in/amparish-s-3aaa5a327/))

## Architecture

```text
c:\art
├── backend/                  # Python aiohttp async API + Pillow/NumPy + SQLite
│   ├── app.py                # Application factory & static asset serving
│   ├── config.py             # Environment & format configuration
│   ├── keys.py               # Typed aiohttp AppKeys
│   ├── models.py             # Pydantic request/response schemas
│   ├── routes/               # /api/health, /api/process, /api/presets, /api/gallery
│   └── services/             # Pillow/NumPy portrait grid sampler & SQLite storage
├── frontend/                 # Vanilla ES modules + monochrome CSS design system
│   ├── index.html            # Multi-view navigation shell (Studio, Presets, Gallery, Export)
│   ├── css/                  # Design tokens, responsive laptop/mobile layout, components
│   └── js/                   # Reactive state store, API/localStorage client, canvas engine
├── tests/                    # Unit & aiohttp integration tests
├── run.py                    # Local & cloud launcher
├── render.yaml               # Full-stack Render blueprint
├── Dockerfile                # Container build for full-stack hosting
└── .github/workflows/        # CI tests & GitHub Pages deployment
```

## Run Locally

```bash
pip install -r requirements.txt
python run.py
```

Open `http://127.0.0.1:8000` in your browser.

## Run Tests

```bash
python -m unittest discover -s tests -v
```
