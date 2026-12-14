"""Sporočilo iz RabbitMQ -> vrstica tabele log_entry (pogodba docs/03 §12.1)."""

import json
from datetime import UTC, datetime
from uuid import UUID

from app.domain.logs import to_entry

MESSAGE = {
    "timestamp": "2026-12-15T16:26:04.797Z",
    "level": "INFO",
    "service": "sales-service",
    "logger": "si.vending.sales.sales.SaleService",
    "method": "POST",
    "url": "http://sales-service:8000/v1/sales",
    "correlationId": "3f2a",
    "message": "Prodaja zabelezena",
    "line": "2026-12-15 16:26:04,797 INFO ... - Prodaja zabelezena",
}
MESSAGE_ID = "0b7e6a1c-2d3f-4a5b-8c9d-0e1f2a3b4c5d"


def test_valid_message_is_mapped_to_columns():
    entry = to_entry(json.dumps(MESSAGE).encode(), MESSAGE_ID)

    assert entry == {
        "message_id": UUID(MESSAGE_ID),
        "ts": datetime(2026, 12, 15, 16, 26, 4, 797000, tzinfo=UTC),
        "level": "INFO",
        "service": "sales-service",
        "logger": "si.vending.sales.sales.SaleService",
        "method": "POST",
        "url": "http://sales-service:8000/v1/sales",
        "correlation_id": "3f2a",
        "message": "Prodaja zabelezena",
        "line": MESSAGE["line"],
    }


def test_optional_fields_may_be_null():
    body = MESSAGE | {"logger": None, "method": None, "url": None, "correlationId": None}

    entry = to_entry(json.dumps(body).encode(), MESSAGE_ID)

    assert entry["method"] is None
    assert entry["url"] is None
    assert entry["correlation_id"] is None


def test_message_without_id_gets_the_same_id_for_the_same_body():
    body = json.dumps(MESSAGE).encode()

    first = to_entry(body, None)
    second = to_entry(body, None)

    assert first["message_id"] == second["message_id"]
    assert first["message_id"] != to_entry(body + b" ", None)["message_id"]


def test_not_json_is_stored_as_unknown():
    entry = to_entry(b"to ni json", MESSAGE_ID)

    assert entry["level"] == "UNKNOWN"
    assert entry["service"] == "unknown"
    assert entry["message"] == "to ni json"
    assert entry["ts"].tzinfo is not None


def test_missing_field_is_stored_as_unknown():
    body = {key: value for key, value in MESSAGE.items() if key != "service"}

    entry = to_entry(json.dumps(body).encode(), MESSAGE_ID)

    assert entry["level"] == "UNKNOWN"
    assert entry["service"] == "unknown"


def test_bad_timestamp_is_stored_as_unknown():
    entry = to_entry(json.dumps(MESSAGE | {"timestamp": "vceraj"}).encode(), MESSAGE_ID)

    assert entry["level"] == "UNKNOWN"


def test_raw_text_of_unknown_message_is_shortened():
    entry = to_entry(b"x" * 10_000, MESSAGE_ID)

    assert len(entry["message"]) == 4000


def test_invalid_message_id_property_is_replaced():
    entry = to_entry(json.dumps(MESSAGE).encode(), "ni-uuid")

    assert isinstance(entry["message_id"], UUID)
