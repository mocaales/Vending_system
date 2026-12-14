"""Outbox nizke zaloge in pošiljanje poročil LOW_STOCK v Monitoring (issue #33)."""

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from uuid import uuid4

from app.domain.expiry import local_today
from tests.integration.helpers import (
    OPERATOR,
    SALES,
    add_machine,
    deliver_reports,
    put_slot,
    refill,
    refill_body,
    slot_body,
)


def deliver(monitoring):
    """Poslana poročila LOW_STOCK v enem prehodu delavca."""
    return deliver_reports(monitoring, "LOW_STOCK")


def sell(client, machine_id, product_id, slot="A1"):
    sale = {"saleId": str(uuid4()), "productId": product_id, "quantity": 1}
    return client.post(f"/v1/inventory/{machine_id}/{slot}/decrease", json=sale, headers=SALES)


def low(slot, product_id, quantity, threshold=2):
    return {
        "slotCode": slot,
        "productId": product_id,
        "quantity": quantity,
        "lowStockThreshold": threshold,
    }


def test_sale_down_to_threshold_sends_report(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=3))
    assert deliver(monitoring) == []  # 3 je nad pragom 2

    sell(client, machine_id, product_id)

    assert deliver(monitoring) == [
        {
            "machineId": machine_id,
            "type": "LOW_STOCK",
            "version": 1,
            "slots": [low("A1", product_id, 2)],
        }
    ]
    assert deliver(monitoring) == []  # poslano poročilo se ne pošlje znova


def test_report_is_posted_to_alerts_with_inventory_token(
    client, machine_id, product_id, monitoring
):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=1))

    deliver(monitoring)

    request = monitoring["requests"][0]
    assert (request.method, request.url.path) == ("POST", "/v1/alerts")
    assert request.headers["X-Service-Token"] == "inventory-token"


def test_report_continues_trace_of_sale(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=3))
    sale = {"saleId": str(uuid4()), "productId": product_id, "quantity": 1}
    url = f"/v1/inventory/{machine_id}/A1/decrease"
    client.post(url, json=sale, headers=SALES | {"X-Trace-Id": "sale-1"})

    assert len(deliver(monitoring)) == 1

    assert monitoring["requests"][-1].headers["X-Trace-Id"] == "sale-1"


def test_stock_changes_and_reports_are_logged(client, machine_id, product_id, monitoring, caplog):
    caplog.set_level(logging.INFO)
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=3))
    sale_id = str(uuid4())
    sale = {"saleId": sale_id, "productId": product_id, "quantity": 1}
    url = f"/v1/inventory/{machine_id}/A1/decrease"
    client.post(url, json=sale, headers=SALES | {"X-Trace-Id": "sale-2"})
    deliver(monitoring)
    batch = {key: slot_body(product_id)[key] for key in ("batchCode", "expiryDate")}
    body = refill_body(machine_id, product_id, **batch)  # ista serija kot v predalu
    refill(client, body)

    logged = [(r.trace_id, r.levelname, r.getMessage()) for r in caplog.records]
    assert (
        "sale-2",
        "INFO",
        f"Stock decreased machineId={machine_id} slot=A1 saleId={sale_id} quantity=1 left=2",
    ) in logged
    report = f"LOW_STOCK report version 1 recorded machineId={machine_id} slots=1"
    assert ("sale-2", "INFO", report) in logged
    assert ("sale-2", "INFO", f"LOW_STOCK report version 1 sent machineId={machine_id}") in logged
    assert any(
        t == "sale-2" and m.startswith("Monitoring POST /v1/alerts -> 201 (") for t, _, m in logged
    )
    messages = [m for _, _, m in logged]
    assert any(m.startswith(f"Machine GET /v1/machines/{machine_id} -> 200 (") for m in messages)
    refill_id = body["refillId"]
    refilled = f"Slot refilled machineId={machine_id} slot=A1 refillId={refill_id} quantity=5 now=7"
    assert refilled in messages


def test_only_latest_report_is_sent(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=3))
    sell(client, machine_id, product_id)  # verzija 1: 2 kosa
    sell(client, machine_id, product_id)  # verzija 2: 1 kos

    reports = deliver(monitoring)

    assert [(r["version"], r["slots"]) for r in reports] == [(2, [low("A1", product_id, 1)])]


def test_refill_above_threshold_sends_empty_slots(client, machine_id, product_id, monitoring):
    body = refill_body(machine_id, product_id)  # 5 kosov iste serije
    batch = {"batchCode": body["batchCode"], "expiryDate": body["expiryDate"]}
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=2, **batch))
    deliver(monitoring)

    refill(client, body)

    assert [(r["version"], r["slots"]) for r in deliver(monitoring)] == [(2, [])]


def test_threshold_change_sends_new_report(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id))
    url = f"/v1/inventory/{machine_id}/A1/threshold"

    client.put(url, json={"lowStockThreshold": 10}, headers=OPERATOR)
    assert deliver(monitoring)[0]["slots"] == [low("A1", product_id, 8, threshold=10)]

    client.put(url, json={"lowStockThreshold": 2}, headers=OPERATOR)
    assert deliver(monitoring)[0]["slots"] == []

    client.put(url, json={"lowStockThreshold": 2}, headers=OPERATOR)
    assert deliver(monitoring) == []  # seznam se ni spremenil


def test_emptied_slot_is_not_in_report(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=1))
    deliver(monitoring)

    client.delete(f"/v1/inventory/{machine_id}/A1", headers=OPERATOR)

    assert deliver(monitoring)[0]["slots"] == []


def test_expired_removal_sends_new_report(client, machine_id, product_id, monitoring):
    yesterday = str(local_today() - timedelta(days=1))
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=1, expiryDate=yesterday))
    put_slot(client, machine_id, "A2", slot_body(product_id, quantity=1))
    deliver(monitoring)

    client.delete(f"/v1/inventory/expired?machineId={machine_id}", headers=OPERATOR)

    assert deliver(monitoring)[0]["slots"] == [low("A2", product_id, 1)]


def test_unreachable_monitoring_does_not_block_sale(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=3))
    monitoring["down"] = True

    response = sell(client, machine_id, product_id)
    assert response.status_code == 201
    assert response.json()["quantityAfter"] == 2
    assert deliver(monitoring) == []

    monitoring["down"] = False  # naslednji prehod poskusi znova
    assert [r["version"] for r in deliver(monitoring)] == [1]


def test_versions_are_counted_per_machine(client, services, product_id, monitoring):
    first, second = add_machine(services), add_machine(services)
    put_slot(client, first, "A1", slot_body(product_id, quantity=1))
    put_slot(client, second, "A1", slot_body(product_id, quantity=1))

    reports = deliver(monitoring)

    assert sorted((r["machineId"], r["version"]) for r in reports) == sorted(
        [(first, 1), (second, 1)]
    )


def test_concurrent_sales_get_consecutive_versions(client, machine_id, product_id, monitoring):
    put_slot(client, machine_id, "A1", slot_body(product_id, quantity=3))
    put_slot(client, machine_id, "A2", slot_body(product_id, quantity=3))

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda slot: sell(client, machine_id, product_id, slot), ["A1", "A2"] * 2))

    # Štiri prodaje so štirikrat spremenile seznam; zadnje poročilo vidi vse.
    assert deliver(monitoring) == [
        {
            "machineId": machine_id,
            "type": "LOW_STOCK",
            "version": 4,
            "slots": [low("A1", product_id, 1), low("A2", product_id, 1)],
        }
    ]
