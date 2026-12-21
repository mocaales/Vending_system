"""Ključ, preverjanje vhoda, CORS in nedosegljiva baza; baza ni potrebna (issue #222)."""

import pytest
from tests.unit.conftest import KEY

VALID = {"imeStoritve": "sales-service", "status": "UP", "odzivniCasMs": 42}


@pytest.mark.parametrize("headers", [{}, {"X-Heartbeat-Key": "wrong"}])
def test_post_without_valid_key_is_401(client, headers):
    response = client.post("/heartbeats", json=VALID, headers=headers)

    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHENTICATED"
    assert response.json()["traceId"] == response.headers["X-Trace-Id"]


@pytest.mark.parametrize(
    "change",
    [
        {"status": "MAYBE"},
        {"odzivniCasMs": -1},
        {"odzivniCasMs": 600001},
        {"odzivniCasMs": "42"},
        {"odzivniCasMs": 4.5},
        {"imeStoritve": "Sales_Service"},
        {"imeStoritve": "-sales"},
        {"imeStoritve": "a" * 64},
        {"extra": 1},
    ],
)
def test_invalid_body_is_422(client, change):
    response = client.post("/heartbeats", json=VALID | change, headers={"X-Heartbeat-Key": KEY})

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("missing", ["imeStoritve", "status", "odzivniCasMs"])
def test_missing_field_is_422(client, missing):
    body = {name: value for name, value in VALID.items() if name != missing}

    response = client.post("/heartbeats", json=body, headers={"X-Heartbeat-Key": KEY})

    assert response.status_code == 422


def test_malformed_json_is_422(client):
    response = client.post(
        "/heartbeats",
        content=b"{not json",
        headers={"X-Heartbeat-Key": KEY, "Content-Type": "application/json"},
    )

    assert response.status_code == 422


@pytest.mark.parametrize("query", ["limit=0", "limit=1001", "offset=-1", "limit=abc"])
def test_bad_history_page_is_422(client, query):
    response = client.get(f"/heartbeats/gateway?{query}")

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("path", ["/status/Bad_Name", "/heartbeats/Bad_Name"])
def test_invalid_service_name_in_path_is_422(client, path):
    assert client.get(path).status_code == 422


def test_unreachable_database_is_503(client):
    response = client.get("/status")

    assert response.status_code == 503
    assert response.json()["code"] == "DEPENDENCY_UNAVAILABLE"


def test_cors_allows_only_listed_origins(client):
    allowed = client.get("/health/live", headers={"Origin": "http://localhost:5173"})
    other = client.get("/health/live", headers={"Origin": "https://evil.example"})

    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "access-control-allow-origin" not in other.headers


def test_cors_allows_only_get(client):
    headers = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"}

    response = client.options("/heartbeats", headers=headers)

    assert response.status_code == 400


def test_key_is_not_logged(client, caplog):
    caplog.set_level("DEBUG")

    client.post("/heartbeats", json=VALID, headers={"X-Heartbeat-Key": "wrong-secret"})

    assert "wrong-secret" not in caplog.text
