"""GET /logs/{datumOd}/{datumDo} in DELETE /logs (docs/03 §12.5)."""

import pytest
from tests.integration.conftest import AUTH
from tests.integration.helpers import log_message, publish


@pytest.fixture
def logs(client, broker):
    """Pet zapisov okoli polnoči 15. in 16. 12. (UTC), uvoženih prek POST /logs."""
    publish(broker, log_message(timestamp="2026-12-14T23:59:59.999Z", message="prej"))
    publish(broker, log_message(timestamp="2026-12-15T00:00:00.000Z", message="zacetek"))
    publish(
        broker,
        log_message(
            timestamp="2026-12-15T12:00:00.000Z",
            message="gateway",
            service="gateway",
            correlationId="trace-2",
        ),
    )
    publish(broker, log_message(timestamp="2026-12-16T23:59:59.999Z", message="konec"))
    publish(broker, log_message(timestamp="2026-12-17T00:00:00.000Z", message="potem"))
    assert client.post("/logs", headers=AUTH).json()["imported"] == 5


def messages(response) -> list[str]:
    return [item["message"] for item in response.json()["items"]]


def test_period_includes_both_days_in_utc(client, logs):
    response = client.get("/logs/2026-12-15/2026-12-16", headers=AUTH)

    assert response.status_code == 200
    assert messages(response) == ["zacetek", "gateway", "konec"]
    assert response.json()["total"] == 3
    assert response.json()["limit"] == 1000
    assert response.json()["offset"] == 0


def test_item_has_contract_fields(client, logs):
    response = client.get("/logs/2026-12-15/2026-12-15?service=gateway", headers=AUTH)
    item = response.json()["items"][0]

    assert set(item) == {
        "id",
        "messageId",
        "timestamp",
        "level",
        "service",
        "logger",
        "method",
        "url",
        "correlationId",
        "message",
        "line",
        "importedAt",
    }
    assert item["timestamp"].startswith("2026-12-15T12:00:00")
    assert item["correlationId"] == "trace-2"


def test_filter_by_correlation_id(client, logs):
    response = client.get("/logs/2026-12-14/2026-12-17?correlationId=trace-2", headers=AUTH)

    assert messages(response) == ["gateway"]


def test_filter_by_service_and_level(client, logs):
    url = "/logs/2026-12-14/2026-12-17?service=sales-service&level=INFO"

    assert len(messages(client.get(url, headers=AUTH))) == 4
    assert messages(client.get(url.replace("INFO", "ERROR"), headers=AUTH)) == []


def test_limit_and_offset(client, logs):
    response = client.get("/logs/2026-12-14/2026-12-17?limit=2&offset=1", headers=AUTH)

    assert messages(response) == ["zacetek", "gateway"]
    assert response.json()["total"] == 5


def test_delete_removes_all_logs(client, logs):
    response = client.delete("/logs", headers=AUTH)

    assert response.status_code == 204
    assert client.get("/logs/2026-12-14/2026-12-17", headers=AUTH).json()["total"] == 0
