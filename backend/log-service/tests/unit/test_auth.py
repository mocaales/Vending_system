"""Vsi klici razen /health/* zahtevajo X-Service-Token = LOG_SERVICE_TOKEN (sicer 401)."""

import pytest

PATHS = [
    ("POST", "/logs"),
    ("GET", "/logs/2026-12-15/2026-12-15"),
    ("DELETE", "/logs"),
]


@pytest.mark.parametrize(("method", "path"), PATHS)
def test_missing_token_is_unauthenticated(client, method, path):
    response = client.request(method, path, headers={"X-Trace-Id": "trace-401"})

    assert response.status_code == 401
    assert response.json() == {
        "code": "UNAUTHENTICATED",
        "message": "Missing or invalid service token.",
        "traceId": "trace-401",
    }


@pytest.mark.parametrize(("method", "path"), PATHS)
def test_wrong_token_is_unauthenticated(client, method, path):
    response = client.request(method, path, headers={"X-Service-Token": "wrong"})

    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHENTICATED"
    assert response.json()["traceId"]


def test_health_needs_no_token(client):
    response = client.get("/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "UP"}


def test_service_does_not_start_without_token(monkeypatch):
    from app.core.config import log_service_token

    monkeypatch.delenv("LOG_SERVICE_TOKEN", raising=False)

    with pytest.raises(RuntimeError):
        log_service_token()
