"""GET /logs/{datumOd}/{datumDo}: neveljaven datum ali od > do vrne 422 (pred klicem baze)."""

import pytest
from tests.unit.conftest import AUTH


@pytest.mark.parametrize(
    "path",
    [
        "/logs/2026-12-16/2026-12-15",  # od > do
        "/logs/2026-13-01/2026-12-15",  # ni meseca 13
        "/logs/2026-02-30/2026-03-01",  # ni dneva
        "/logs/20261215/2026-12-15",  # ni oblike YYYY-MM-DD
        "/logs/danes/2026-12-15",
    ],
)
def test_bad_period_is_validation_error(client, path):
    response = client.get(path, headers=AUTH)

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"


def test_limit_above_maximum_is_validation_error(client):
    response = client.get("/logs/2026-12-15/2026-12-15?limit=5001", headers=AUTH)

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"
