"""Prava aplikacija brez baze (lifespan se ne zažene, migracij ni; baza je nedosegljiva)."""

import pytest
from fastapi.testclient import TestClient

KEY = "test-heartbeat-key"


@pytest.fixture
def client(monkeypatch) -> TestClient:
    monkeypatch.setenv("HEARTBEAT_API_KEY", KEY)
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@127.0.0.1:1/none")
    from app.core.database import get_engine
    from app.main import app

    get_engine.cache_clear()  # nova povezava iz DATABASE_URL tega testa
    app.dependency_overrides.clear()
    return TestClient(app)
