"""POST /logs: prenos sporočil iz vrste vending.logs.q v bazo (docs/03 §12.5)."""

import pytest
from app.core.database import get_engine
from sqlalchemy import create_engine, text
from tests.integration.conftest import AUTH
from tests.integration.helpers import log_message, publish, queue_size


def import_logs(client):
    return client.post("/logs", headers=AUTH)


def stored(owner_engine) -> list:
    with owner_engine.connect() as connection:
        return connection.execute(text("SELECT * FROM log_entry ORDER BY id")).all()


def test_three_messages_are_imported_and_queue_is_empty(client, broker, owner_engine):
    for number in range(3):
        publish(broker, log_message(message=f"zapis {number}"))

    response = import_logs(client)

    assert response.status_code == 200
    assert response.json() == {"imported": 3, "duplicates": 0, "remaining": 0}
    assert queue_size(broker) == 0
    assert [row.message for row in stored(owner_engine)] == ["zapis 0", "zapis 1", "zapis 2"]


def test_second_import_finds_nothing(client, broker):
    publish(broker, log_message())
    import_logs(client)

    response = import_logs(client)

    assert response.json() == {"imported": 0, "duplicates": 0, "remaining": 0}


def test_redelivered_message_is_not_stored_twice(client, broker, owner_engine):
    message_id = publish(broker, log_message())
    import_logs(client)
    publish(broker, log_message(), message_id=message_id)  # ponovna dostava

    response = import_logs(client)

    assert response.json() == {"imported": 0, "duplicates": 1, "remaining": 0}
    assert len(stored(owner_engine)) == 1


def test_database_error_leaves_messages_in_queue(client, broker, owner_engine):
    for _ in range(3):
        publish(broker, log_message())
    unreachable = create_engine(
        "postgresql+psycopg://user:pass@127.0.0.1:1/none", connect_args={"connect_timeout": 1}
    )
    client.app.dependency_overrides[get_engine] = lambda: unreachable

    response = import_logs(client)

    assert response.status_code == 503
    assert response.json()["code"] == "DEPENDENCY_UNAVAILABLE"
    assert queue_size(broker) == 3
    assert stored(owner_engine) == []


def test_invalid_message_is_stored_as_unknown_and_does_not_block(client, broker, owner_engine):
    publish(broker, b"to ni json")
    publish(broker, log_message(message="veljaven"))

    response = import_logs(client)

    assert response.json()["imported"] == 2
    rows = stored(owner_engine)
    assert [(row.level, row.service, row.message) for row in rows] == [
        ("UNKNOWN", "unknown", "to ni json"),
        ("INFO", "sales-service", "veljaven"),
    ]
    assert queue_size(broker) == 0


@pytest.mark.parametrize(
    ("variable", "value"),
    [
        ("RABBITMQ_PORT", "1"),  # na tem portu ni brokerja
        ("RABBITMQ_HOST", "rabbitmq.invalid"),  # ime se ne razreši (zabojnik je ustavljen)
    ],
)
def test_broker_down_is_service_unavailable(client, monkeypatch, variable, value):
    monkeypatch.setenv(variable, value)

    response = import_logs(client)

    assert response.status_code == 503
    assert response.json()["code"] == "BROKER_UNAVAILABLE"
    assert response.json()["traceId"]
