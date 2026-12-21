"""Zagon monitorja: migracije, zdravje in obvezen ključ (issue #222)."""

import pytest
from fastapi.testclient import TestClient


def test_health(client):
    assert client.get("/health/live").json() == {"status": "UP"}
    assert client.get("/health/ready").json() == {"status": "UP"}


def test_monitor_does_not_start_without_the_key(client, monkeypatch):
    monkeypatch.delenv("HEARTBEAT_API_KEY")

    with pytest.raises(RuntimeError, match="HEARTBEAT_API_KEY"):
        with TestClient(client.app):
            pass
