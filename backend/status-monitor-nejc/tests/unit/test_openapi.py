"""Commitan openapi.yaml se ujema s kodo; Swagger UI je na /docs (issue #222).

Po spremembi poti ali modelov: python export_openapi.py
"""

from pathlib import Path

import yaml

SPEC = Path(__file__).parents[2] / "openapi.yaml"


def test_committed_spec_matches_the_code(client):
    committed = yaml.safe_load(SPEC.read_text(encoding="utf-8"))

    assert client.get("/openapi.json").json() == committed


def test_spec_has_the_four_calls_and_the_key(client):
    spec = client.get("/openapi.json").json()

    assert set(spec["paths"]) == {
        "/heartbeats",
        "/status",
        "/status/{imeStoritve}",
        "/heartbeats/{imeStoritve}",
    }
    scheme = spec["components"]["securitySchemes"]["HeartbeatKey"]
    assert scheme == scheme | {"type": "apiKey", "in": "header", "name": "X-Heartbeat-Key"}
    assert spec["servers"][0]["url"] == "/"


def test_swagger_ui_is_on_docs(client):
    response = client.get("/docs")

    assert response.status_code == 200
    assert "/openapi.json" in response.text
