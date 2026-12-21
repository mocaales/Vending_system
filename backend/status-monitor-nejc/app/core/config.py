"""Nastavitve monitorja. Vse pridejo iz okolja (na Renderju iz nadzorne plošče), nič ni v kodi."""

import os

EXPECTED_SERVICES = (
    "machine-service,monitoring-service,sales-service,product-service,"
    "inventory-service,log-service,gateway"
)
CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,https://localhost:5443"


def database_url() -> str:
    """Neon da postgresql://...; SQLAlchemy za psycopg 3 potrebuje postgresql+psycopg://..."""
    url = os.environ["DATABASE_URL"]
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def heartbeat_api_key() -> str:
    """Skupni ključ treh monitorjev; pošiljatelj ga pošlje v glavi X-Heartbeat-Key."""
    key = os.environ.get("HEARTBEAT_API_KEY", "")
    if not key:
        raise RuntimeError("HEARTBEAT_API_KEY must be set.")
    return key


def expected_services() -> list[str]:
    """Storitve, ki so v GET /status vedno, tudi preden se javijo."""
    names = os.environ.get("EXPECTED_SERVICES") or EXPECTED_SERVICES
    return sorted({name.strip() for name in names.split(",") if name.strip()})


def down_after_seconds() -> int:
    return int(os.environ.get("DOWN_AFTER_SECONDS") or 90)


def history_days() -> int:
    return int(os.environ.get("HISTORY_DAYS") or 7)


def cors_origins() -> list[str]:
    """Izvori, ki smejo brati monitor iz brskalnika (Web UI); '*' ni dovoljen."""
    origins = [o.strip() for o in (os.environ.get("CORS_ORIGINS") or CORS_ORIGINS).split(",")]
    origins = [origin for origin in origins if origin]
    if "*" in origins:
        raise RuntimeError("CORS_ORIGINS must list origins, '*' is not allowed.")
    return origins
