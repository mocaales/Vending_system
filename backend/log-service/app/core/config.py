"""Nastavitve storitve. Vse pridejo iz okolja (Compose jih prebere iz .env), nič ni v kodi."""

import os


def database_url() -> str:
    """Izvajalna vloga (samo vrstice), npr. postgresql+psycopg://log_app:<geslo>@log-db/log."""
    return os.environ["DATABASE_URL"]


def migration_database_url() -> str:
    """Lastnik sheme, samo za migracije ob zagonu, npr. postgresql+psycopg://log:<geslo>@..."""
    return os.environ["MIGRATION_DATABASE_URL"]


def log_service_token() -> str:
    """Žeton, ki ga mora poslati vsak klicatelj v glavi X-Service-Token."""
    token = os.environ.get("LOG_SERVICE_TOKEN", "")
    if not token:
        raise RuntimeError("LOG_SERVICE_TOKEN must be set.")
    return token


def rabbitmq_settings() -> dict:
    """Broker in uporabnik, ki sme samo brati vrsto vending.logs.q."""
    return {
        "host": os.environ.get("RABBITMQ_HOST", "rabbitmq"),
        "port": int(os.environ.get("RABBITMQ_PORT", "5672")),
        "user": os.environ.get("RABBITMQ_LOG_CONSUMER_USER", ""),
        "password": os.environ.get("RABBITMQ_LOG_CONSUMER_PASSWORD", ""),
    }


def heartbeat_settings() -> dict:
    """Monitorji v oblaku (docs/03 §13.5): naslovi, skupni ključ in razmik med cikli."""
    return {
        "urls": {
            name: os.environ.get(f"HEARTBEAT_URL_{name.upper()}", "")
            for name in ("ales", "nejc", "darko")
        },
        "key": os.environ.get("HEARTBEAT_API_KEY", "").strip(),
        "interval": int(os.environ.get("HEARTBEAT_INTERVAL_SECONDS") or 30),
    }
