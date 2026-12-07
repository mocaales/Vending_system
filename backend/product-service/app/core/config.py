"""Nastavitve storitve. Vse pridejo iz okolja (Compose jih prebere iz .env), nič ni v kodi."""

import os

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
    """Izvajalna vloga (samo vrstice), npr. postgresql+psycopg://product_app:<geslo>@product-db/product."""
    return os.environ["DATABASE_URL"]


def migration_database_url() -> str:
    """Lastnik sheme, samo za migracije ob zagonu, npr. postgresql+psycopg://product:<geslo>@..."""
    return os.environ["MIGRATION_DATABASE_URL"]


def own_service_token() -> str:
    """Žeton, s katerim Product kliče druge storitve."""
    return os.environ.get("PRODUCT_SERVICE_TOKEN", "")


def sales_url() -> str:
    return os.environ.get("SALES_URL", "http://sales-service:8000")


def jwt_secret() -> str:
    """Skupna skrivnost za podpis JWT (HS256), enaka kot v gatewayu; vsaj 32 znakov."""
    secret = os.environ.get("JWT_SECRET", "")
    if len(secret.encode()) < 32:
        raise RuntimeError("JWT_SECRET must contain at least 32 bytes.")
    return secret


def service_tokens() -> dict[str, str]:
    """Znani žetoni klicateljev; nenastavljen (prazen) žeton se ne upošteva."""
    tokens = {}
    for caller, variable in SERVICE_TOKEN_VARIABLES.items():
        token = os.environ.get(variable, "")
        if token:
            tokens[caller] = token
    return tokens
