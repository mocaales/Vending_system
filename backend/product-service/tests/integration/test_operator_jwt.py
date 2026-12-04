"""JWT operaterja (#134): Product sam preveri žeton, ki ga posreduje gateway."""

import pytest
from tests.integration.helpers import GATEWAY, OPERATOR, SALES
from tests.tokens import REJECTED


def test_valid_token_passes(client):
    assert client.get("/v1/categories", headers=OPERATOR).status_code == 200


@pytest.mark.parametrize(("case", "authorization", "code"), REJECTED, ids=[c[0] for c in REJECTED])
def test_bad_token_is_rejected(client, case, authorization, code):
    response = client.get("/v1/categories", headers=GATEWAY | authorization())

    assert response.status_code == 401
    assert response.json()["code"] == code


def test_sales_reads_products_without_jwt(client):
    """Klic storitev-storitev (Sales -> Product) nima operaterja, zato JWT ni potreben."""
    assert client.get("/v1/products", headers=SALES).status_code == 200
