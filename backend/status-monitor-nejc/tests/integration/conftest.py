"""Integracijski testi: prava baza PostgreSQL v zabojniku (Testcontainers) in nadzorovana ura."""

from datetime import UTC, datetime, timedelta

import pytest
from app.core.clock import utc_now
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from testcontainers.community.postgres import PostgresContainer

KEY = "test-heartbeat-key"
AUTH = {"X-Heartbeat-Key": KEY}
START = datetime(2026, 12, 21, 10, 0, 0, tzinfo=UTC)


class Clock:
    """Ura, ki jo test premika sam, npr. clock.advance(91)."""

    def __init__(self):
        self.now = START

    def advance(self, seconds: float) -> None:
        self.now += timedelta(seconds=seconds)


@pytest.fixture(scope="session")
def database_url():
    with PostgresContainer("postgres:17-alpine", driver=None) as postgres:
        yield postgres.get_connection_url()  # postgresql://..., kot ga da Neon


@pytest.fixture(scope="session")
def engine(database_url):
    engine = create_engine(database_url.replace("postgresql://", "postgresql+psycopg://"))
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def client(database_url):
    """Prava aplikacija; ob zagonu (with) se izvedejo migracije."""
    mp = pytest.MonkeyPatch()
    mp.setenv("DATABASE_URL", database_url)
    mp.setenv("HEARTBEAT_API_KEY", KEY)
    from app.core.database import get_engine
    from app.main import app

    get_engine.cache_clear()
    with TestClient(app) as test_client:
        yield test_client
    mp.undo()
    get_engine.cache_clear()


@pytest.fixture
def clock(client) -> Clock:
    clock = Clock()
    client.app.dependency_overrides[utc_now] = lambda: clock.now
    return clock


@pytest.fixture(autouse=True)
def empty_table(client, engine):
    """Vsak test začne s prazno tabelo."""
    yield
    client.app.dependency_overrides.clear()
    with engine.begin() as connection:
        connection.execute(text("TRUNCATE heartbeat"))


def send(client, name: str = "gateway", status: str = "UP", ms: int = 42):
    body = {"imeStoritve": name, "status": status, "odzivniCasMs": ms}
    return client.post("/heartbeats", json=body, headers=AUTH)
