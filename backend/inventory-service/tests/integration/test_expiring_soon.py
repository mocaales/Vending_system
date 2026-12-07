"""Outbox EXPIRING_SOON: predali, ki jim rok poteče v EXPIRY_WARNING_DAYS dneh (#157)."""

from datetime import UTC, datetime, timedelta

from app.core.database import get_engine
from app.domain.alerts import refresh_expiring
from app.domain.expiry import local_today
from sqlalchemy.orm import Session
from tests.integration.helpers import (
    OPERATOR,
    deliver_reports,
    put_slot,
    refill,
    refill_body,
    slot_body,
)


def in_days(days):
    return str(local_today() + timedelta(days=days))


def put_expiring(client, machine_id, product_id, slot, days, quantity=8):
    body = slot_body(product_id, expiryDate=in_days(days), quantity=quantity)
    return put_slot(client, machine_id, slot, body)


def soon(slot, product_id, days, quantity=8):
    return {
        "slotCode": slot,
        "productId": product_id,
        "batchCode": "L2026-11-17",
        "expiryDate": in_days(days),
        "quantity": quantity,
    }


def deliver(monitoring):
    """Poslana poročila EXPIRING_SOON v enem prehodu delavca."""
    return deliver_reports(monitoring, "EXPIRING_SOON")


def test_slot_expiring_tomorrow_is_reported(client, machine_id, product_id, monitoring):
    put_expiring(client, machine_id, product_id, "A1", days=1)
    put_expiring(client, machine_id, product_id, "A2", days=5)

    assert deliver(monitoring) == [
        {
            "machineId": machine_id,
            "type": "EXPIRING_SOON",
            "version": 1,
            "slots": [soon("A1", product_id, 1)],
        }
    ]
    assert deliver(monitoring) == []  # poslano poročilo se ne pošlje znova


def test_window_includes_warning_day_and_expired_stock(client, machine_id, product_id, monitoring):
    put_expiring(client, machine_id, product_id, "A1", days=-1)  # potekla, še ni izpraznjena
    put_expiring(client, machine_id, product_id, "A2", days=2)  # zadnji dan okna (privzeto 2)

    assert deliver(monitoring)[0]["slots"] == [
        soon("A1", product_id, -1),
        soon("A2", product_id, 2),
    ]


def test_slot_after_window_is_not_reported(client, machine_id, product_id, monitoring):
    put_expiring(client, machine_id, product_id, "A1", days=3)

    assert deliver(monitoring) == []


def test_warning_days_come_from_environment(
    client, machine_id, product_id, monitoring, monkeypatch
):
    monkeypatch.setenv("EXPIRY_WARNING_DAYS", "5")

    put_expiring(client, machine_id, product_id, "A1", days=5)

    assert deliver(monitoring)[0]["slots"] == [soon("A1", product_id, 5)]


def test_emptying_removes_slot_from_report(client, machine_id, product_id, monitoring):
    put_expiring(client, machine_id, product_id, "A1", days=1)
    deliver(monitoring)

    client.delete(f"/v1/inventory/{machine_id}/A1", headers=OPERATOR)

    assert [(r["version"], r["slots"]) for r in deliver(monitoring)] == [(2, [])]


def test_daily_refresh_reports_slot_entering_window(client, machine_id, product_id, monitoring):
    put_expiring(client, machine_id, product_id, "A1", days=3)
    assert deliver(monitoring) == []

    tomorrow = datetime.now(UTC) + timedelta(days=1)  # zaloga se ni spremenila, le dan je nov
    with Session(get_engine()) as session:
        refresh_expiring(session, tomorrow)

    assert [(r["version"], r["slots"]) for r in deliver(monitoring)] == [
        (1, [soon("A1", product_id, 3)])
    ]

    with Session(get_engine()) as session:
        refresh_expiring(session, tomorrow)  # ponovni preračun istega dne nič ne spremeni
    assert deliver(monitoring) == []


def test_unreachable_monitoring_does_not_block_refill(client, machine_id, product_id, monitoring):
    monitoring["down"] = True

    response = refill(client, refill_body(machine_id, product_id, expiryDate=in_days(1)))
    assert response.status_code == 201
    assert deliver(monitoring) == []

    monitoring["down"] = False  # naslednji prehod poskusi znova
    assert [r["version"] for r in deliver(monitoring)] == [1]
