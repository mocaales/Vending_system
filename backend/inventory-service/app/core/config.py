"""Nastavitve storitve. Vse pridejo iz okolja (Compose jih prebere iz .env), nič ni v kodi."""

import os

SERVICE_NAME = "inventory-service"  # ime v dnevniških zapisih (docs/03 §12)

# Ime klicatelja -> spremenljivka okolja z njegovim notranjim žetonom (glava X-Service-Token).
SERVICE_TOKEN_VARIABLES = {
    "gateway": "GATEWAY_SERVICE_TOKEN",
    "machine": "MACHINE_SERVICE_TOKEN",
    "monitoring": "MONITORING_SERVICE_TOKEN",
    "sales": "SALES_SERVICE_TOKEN",
    "inventory": "INVENTORY_SERVICE_TOKEN",
    "product": "PRODUCT_SERVICE_TOKEN",
}


def database_url() -> str:
    """Izvajalna vloga (samo vrstice), npr. postgresql+psycopg://inventory_app:<geslo>@inventory-db/inventory."""
    return os.environ["DATABASE_URL"]


def migration_database_url() -> str:
    """Lastnik sheme, samo za migracije ob zagonu, npr. postgresql+psycopg://inventory:<geslo>@..."""
    return os.environ["MIGRATION_DATABASE_URL"]


def own_service_token() -> str:
    """Žeton, s katerim Inventory kliče druge storitve."""
    return os.environ.get("INVENTORY_SERVICE_TOKEN", "")


def machine_url() -> str:
    return os.environ.get("MACHINE_URL", "http://machine-service:8000")


def product_url() -> str:
    return os.environ.get("PRODUCT_URL", "http://product-service:8000")


def monitoring_url() -> str:
    return os.environ.get("MONITORING_URL", "http://monitoring-service:8000")


def low_stock_worker_enabled() -> bool:
    """Delavec outboxa poročil teče v ozadju; testi ga izklopijo z LOW_STOCK_WORKER=off."""
    return os.environ.get("LOW_STOCK_WORKER", "on") != "off"


def expiry_warning_days() -> int:
    """Koliko dni pred rokom je predal v poročilu EXPIRING_SOON (privzeto 2)."""
    return int(os.environ.get("EXPIRY_WARNING_DAYS", "2"))


def jwt_secret() -> str:
    """Skupna skrivnost za podpis JWT (HS256), enaka kot v gatewayu; vsaj 32 znakov."""
    secret = os.environ.get("JWT_SECRET", "")
    if len(secret.encode()) < 32:
        raise RuntimeError("JWT_SECRET must contain at least 32 bytes.")
    return secret


def log_level() -> str:
    """Najnižja stopnja zapisa (LOG_LEVEL); neznana vrednost pomeni INFO."""
    level = os.environ.get("LOG_LEVEL", "INFO").upper()
    return level if level in ("DEBUG", "INFO", "WARN", "WARNING", "ERROR") else "INFO"


def rabbitmq_log_settings() -> dict | None:
    """Prenos zapisov v RabbitMQ (docs/03 §12.4); None, če LOG_AMQP_ENABLED ni true."""
    if os.environ.get("LOG_AMQP_ENABLED", "false").lower() != "true":
        return None
    return {
        "host": os.environ.get("RABBITMQ_HOST", "rabbitmq"),
        "port": int(os.environ.get("RABBITMQ_PORT", "5672")),
        "user": os.environ.get("RABBITMQ_LOG_USER", ""),
        "password": os.environ.get("RABBITMQ_LOG_PASSWORD", ""),
    }


def service_tokens() -> dict[str, str]:
    """Znani žetoni klicateljev; nenastavljen (prazen) žeton se ne upošteva."""
    tokens = {}
    for caller, variable in SERVICE_TOKEN_VARIABLES.items():
        token = os.environ.get(variable, "")
        if token:
            tokens[caller] = token
    return tokens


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
