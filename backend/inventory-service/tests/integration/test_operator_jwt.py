"""JWT operaterja (#134) in njegova vloga (#161): Inventory sam preveri žeton iz gatewaya."""

import pytest
from tests.integration.helpers import (
    GATEWAY,
    MACHINE,
    OPERATOR,
    VIEWER,
    movements,
    put_slot,
    slot_body,
)
from tests.tokens import REJECTED


def test_valid_token_passes(client):
    assert client.get("/v1/inventory/movements", headers=OPERATOR).status_code == 200


@pytest.mark.parametrize(("case", "authorization", "code"), REJECTED, ids=[c[0] for c in REJECTED])
def test_bad_token_is_rejected(client, case, authorization, code):
    response = client.get("/v1/inventory/movements", headers=GATEWAY | authorization())

    assert response.status_code == 401
    assert response.json()["code"] == code


def test_machine_reads_stock_without_jwt(client, machine_id):
    """Klic storitev-storitev (Machine -> Inventory) nima operaterja, zato JWT ni potreben."""
    assert client.get(f"/v1/inventory/{machine_id}", headers=MACHINE).status_code == 200


def test_admin_writes(client, machine_id, product_id):
    response = put_slot(client, machine_id, "A1", slot_body(product_id))

    assert response.status_code == 200


def test_viewer_reads(client):
    assert client.get("/v1/inventory/movements", headers=VIEWER).status_code == 200


def test_viewer_cannot_write(client, machine_id, product_id):
    response = client.put(
        f"/v1/inventory/{machine_id}/A1", json=slot_body(product_id), headers=VIEWER
    )

    assert response.status_code == 403
    assert response.json()["code"] == "ROLE_FORBIDDEN"
    assert movements(machine_id) == []
