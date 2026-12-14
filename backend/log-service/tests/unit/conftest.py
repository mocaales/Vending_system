"""Prava aplikacija brez baze in brez brokerja (lifespan se ne zažene, migracij ni)."""

import pytest
from fastapi.testclient import TestClient

TOKEN = "log-token"
AUTH = {"X-Service-Token": TOKEN}


@pytest.fixture
def client(monkeypatch) -> TestClient:
    monkeypatch.setenv("LOG_SERVICE_TOKEN", TOKEN)
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@127.0.0.1:1/none")
    from app.main import app

    app.dependency_overrides.clear()
    return TestClient(app)
