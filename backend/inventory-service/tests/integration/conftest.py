"""Integracijski testi tečejo na pravi bazi PostgreSQL v zabojniku (Testcontainers)."""

import json

import httpx
import pytest
from app.clients.machine import MachineClient, get_machine_client
from app.clients.monitoring import MonitoringClient
from app.clients.product import ProductClient, get_product_client
from app.core.database import Base
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from testcontainers.community.postgres import PostgresContainer
from tests.integration.helpers import SERVICE_TOKENS, add_machine, add_product
from tests.tokens import JWT_SECRET


@pytest.fixture(scope="session")
def database_url():
    """Povezava lastnika sheme (z njo tečejo migracije)."""
    with PostgresContainer("postgres:17-alpine", driver="psycopg") as postgres:
        yield postgres.get_connection_url()


@pytest.fixture(scope="session")
def owner_engine(database_url):
    """Lastnik sheme: samo za pripravo testov (TRUNCATE, alembic_version)."""
    engine = create_engine(database_url)
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def client(database_url):
    """Prava aplikacija; ob zagonu (with) se izvedejo migracije."""
    mp = pytest.MonkeyPatch()
    # storitev teče z izvajalno vlogo, migracije kot lastnik (enako kot v Compose)
    app_url = make_url(database_url).set(username="inventory_app", password="app-password")
    mp.setenv("DATABASE_URL", app_url.render_as_string(hide_password=False))
    mp.setenv("MIGRATION_DATABASE_URL", database_url)
    mp.setenv("JWT_SECRET", JWT_SECRET)
    mp.setenv("LOW_STOCK_WORKER", "off")  # testi pošiljanje sprožijo sami (send_pending)
    for variable, token in SERVICE_TOKENS.items():
        mp.setenv(variable, token)
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
    mp.undo()


@pytest.fixture
def services(client):
    """Lažna Machine in Product. Test doda avtomate in izdelke ali nastavi `down` (ne odgovarja)."""
    fake = {"machines": {}, "products": {}, "down": False, "requests": []}

    def handle(request: httpx.Request) -> httpx.Response:
        fake["requests"].append(request)
        if fake["down"]:
            raise httpx.ConnectError("service is down")
        kind, record_id = request.url.path.split("/")[2:4]  # /v1/machines/{id}
        record = fake[kind].get(record_id)
        if record is None:
            return httpx.Response(404, json={"code": "NOT_FOUND"})
        return httpx.Response(200, json=record)

    transport = httpx.MockTransport(handle)
    machines = MachineClient("Machine", "http://machine", "inventory-token", transport)
    products = ProductClient("Product", "http://product", "inventory-token", transport)
    client.app.dependency_overrides[get_machine_client] = lambda: machines
    client.app.dependency_overrides[get_product_client] = lambda: products
    yield fake
    client.app.dependency_overrides.clear()


@pytest.fixture
def machine_id(services):
    """Avtomat s predaloma A1 in A2, ki ga pozna lažni Machine."""
    return add_machine(services)


@pytest.fixture
def product_id(services):
    """Aktiven izdelek, ki ga pozna lažni Product."""
    return add_product(services)


@pytest.fixture(autouse=True)
def empty_tables(client, owner_engine):
    """Vsak test začne s prazno bazo."""
    yield
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    if tables:
        with owner_engine.begin() as connection:
            connection.execute(text(f"TRUNCATE {tables} CASCADE"))


@pytest.fixture
def monitoring():
    """Lažni Monitoring: shrani prejeta poročila; `down` pomeni, da ne odgovarja."""
    fake = {"reports": [], "requests": [], "down": False}

    def handle(request: httpx.Request) -> httpx.Response:
        if fake["down"]:
            raise httpx.ConnectError("monitoring is down")
        fake["requests"].append(request)
        fake["reports"].append(json.loads(request.content))
        return httpx.Response(201, json={"outcome": "OPENED"})

    transport = httpx.MockTransport(handle)
    fake["client"] = MonitoringClient(
        "Monitoring", "http://monitoring", "inventory-token", transport
    )
    return fake
