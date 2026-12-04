"""JWT operaterja (#134): Inventory sam preveri žeton, ki ga posreduje gateway."""

import pytest
from tests.integration.helpers import GATEWAY, MACHINE, OPERATOR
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
