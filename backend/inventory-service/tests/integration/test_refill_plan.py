"""Plan polnjenja GET /v1/inventory/refill-plan: predali, ki jih je treba napolniti ali izprazniti
(#160)."""

from datetime import timedelta

import pytest
from app.domain.expiry import local_today
from tests.integration.helpers import (
    FRONTEND_API,
    OPERATOR,
    SALES,
    add_machine,
    put_slot,
    slot_body,
)


def in_days(days):
    return str(local_today() + timedelta(days=days))


def put(client, machine_id, product_id, slot, days=14, quantity=8, threshold=2):
    body = slot_body(
        product_id, expiryDate=in_days(days), quantity=quantity, lowStockThreshold=threshold
    )
    assert put_slot(client, machine_id, slot, body).status_code == 200


def plan(client, headers=OPERATOR, **params):
    return client.get("/v1/inventory/refill-plan", params=params, headers=headers)


def reasons(response):
    return {item["slot"]: item["reasons"] for item in response.json()["items"]}


@pytest.fixture
def machine(services):
    """Avtomat s petimi predali."""
    return add_machine(services, slots=("A1", "A2", "A3", "A4", "A5"))


def test_each_reason_has_its_slot(client, machine, product_id):
    put(client, machine, product_id, "A1")
    client.delete(f"/v1/inventory/{machine}/A1", headers=OPERATOR)  # prazen
    put(client, machine, product_id, "A2", quantity=2)  # do praga 2
    put(client, machine, product_id, "A3", days=1)
    put(client, machine, product_id, "A4", days=-1)
    put(client, machine, product_id, "A5")  # v redu: ni v planu

    response = plan(client, machineId=machine)

    assert response.status_code == 200
    assert reasons(response) == {
        "A1": ["EMPTY"],
        "A2": ["LOW_STOCK"],
        "A3": ["EXPIRING_SOON"],
        "A4": ["EXPIRED"],
    }
    assert response.json()["total"] == 4


def test_slot_with_several_reasons_has_all(client, machine, product_id):
    put(client, machine, product_id, "A1", days=2, quantity=1)
    put(client, machine, product_id, "A2", days=-1, quantity=1)

    assert reasons(plan(client, machineId=machine)) == {
        "A1": ["LOW_STOCK", "EXPIRING_SOON"],
        "A2": ["LOW_STOCK", "EXPIRED"],
    }


def test_item_has_slot_fields_and_reasons(client, machine, product_id):
    put(client, machine, product_id, "A1", days=1)

    assert plan(client, machineId=machine).json() == {
        "items": [
            {
                "machineId": machine,
                "slot": "A1",
                "productId": product_id,
                "batchCode": "L2026-11-17",
                "expiryDate": in_days(1),
                "quantity": 8,
                "lowStockThreshold": 2,
                "reasons": ["EXPIRING_SOON"],
            }
        ],
        "total": 1,
    }


def test_filter_by_machine_and_order(client, services, product_id):
    first, second = sorted([add_machine(services), add_machine(services)])
    put(client, second, product_id, "A2", quantity=1)
    put(client, first, product_id, "A1", quantity=1)
    put(client, second, product_id, "A1", quantity=1)

    everything = plan(client).json()["items"]
    only_second = plan(client, machineId=second).json()["items"]

    assert [(i["machineId"], i["slot"]) for i in everything] == [
        (first, "A1"),
        (second, "A1"),
        (second, "A2"),
    ]
    assert [i["slot"] for i in only_second] == ["A1", "A2"]


@pytest.mark.parametrize(
    ("within", "days", "expected"),
    [
        (None, 2, True),  # privzeto 2 dni
        (None, 3, False),
        (0, 0, True),  # spodnja meja: samo danes
        (0, 1, False),
        (30, 30, True),  # zgornja meja
        (5, 5, True),
    ],
)
def test_expiry_within_days(client, machine, product_id, within, days, expected):
    put(client, machine, product_id, "A1", days=days)
    params = {"machineId": machine} | ({"expiryWithinDays": within} if within is not None else {})

    assert ("A1" in reasons(plan(client, **params))) is expected


@pytest.mark.parametrize("within", [-1, 31])
def test_expiry_within_days_out_of_range(client, within):
    response = plan(client, expiryWithinDays=within)

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


def test_frontend_api_reads_plan_and_sales_does_not(client):
    assert plan(client, headers=FRONTEND_API).status_code == 200
    assert plan(client, headers=SALES).status_code == 403
