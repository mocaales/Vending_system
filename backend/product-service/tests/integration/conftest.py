"""Integracijski testi tečejo na pravi bazi PostgreSQL v zabojniku (Testcontainers)."""

import pytest
from app.core.database import Base
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from testcontainers.community.postgres import PostgresContainer
from tests.integration.helpers import SERVICE_TOKENS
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
    app_url = make_url(database_url).set(username="product_app", password="app-password")
    mp.setenv("DATABASE_URL", app_url.render_as_string(hide_password=False))
    mp.setenv("MIGRATION_DATABASE_URL", database_url)
    mp.setenv("JWT_SECRET", JWT_SECRET)
    for variable, token in SERVICE_TOKENS.items():
        mp.setenv(variable, token)
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
    mp.undo()


@pytest.fixture(autouse=True)
def empty_tables(client, owner_engine):
    """Vsak test začne s prazno bazo."""
    yield
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    if tables:
        with owner_engine.begin() as connection:
            connection.execute(text(f"TRUNCATE {tables} CASCADE"))
