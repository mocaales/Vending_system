"""Štirje klici monitorja s pravo bazo (docs/03 §13, issue #222)."""

from tests.integration.conftest import send

EXPECTED = [
    "gateway",
    "inventory-service",
    "log-service",
    "machine-service",
    "monitoring-service",
    "product-service",
    "sales-service",
]


def test_post_stores_the_heartbeat(client, clock):
    response = send(client, "sales-service", "UP", 42)

    assert response.status_code == 201
    body = response.json()
    assert body == {
        "id": body["id"],
        "imeStoritve": "sales-service",
        "status": "UP",
        "odzivniCasMs": 42,
        "prejetOb": "2026-12-21T10:00:00Z",  # čas določi monitor
    }
    history = client.get("/heartbeats/sales-service").json()
    assert history["items"] == [body]


def test_status_lists_all_expected_services_before_they_report(client, clock):
    response = client.get("/status")

    assert response.status_code == 200
    body = response.json()
    assert body["cas"] == "2026-12-21T10:00:00Z"
    assert body["pragSekund"] == 90
    assert [s["imeStoritve"] for s in body["storitve"]] == EXPECTED
    assert body["storitve"][0] == {
        "imeStoritve": "gateway",
        "status": "DOWN",
        "zadnjiHeartbeat": None,
        "odzivniCasMs": None,
    }


def test_status_shows_the_last_heartbeat_and_other_reported_services(client, clock):
    send(client, "gateway", "UP", 10)
    clock.advance(5)
    send(client, "gateway", "UP", 7)
    send(client, "extra-service", "UP", 3)

    services = {s["imeStoritve"]: s for s in client.get("/status").json()["storitve"]}

    assert services["gateway"] == {
        "imeStoritve": "gateway",
        "status": "UP",
        "zadnjiHeartbeat": "2026-12-21T10:00:05Z",
        "odzivniCasMs": 7,
    }
    assert services["extra-service"]["status"] == "UP"
    assert list(services) == sorted(services)


def test_service_goes_down_after_90_seconds_and_up_again(client, clock):
    send(client, "gateway")

    clock.advance(90)
    assert client.get("/status/gateway").json()["status"] == "UP"

    clock.advance(1)
    detail = client.get("/status/gateway").json()
    assert detail["status"] == "DOWN"
    assert detail["starostSekund"] == 91
    assert detail["zadnjiJavljeniStatus"] == "UP"

    send(client, "gateway")
    assert client.get("/status/gateway").json()["status"] == "UP"


def test_reported_down_is_down_at_once(client, clock):
    send(client, "gateway", "DOWN", 3)

    assert client.get("/status/gateway").json()["status"] == "DOWN"


def test_status_detail(client, clock):
    send(client, "sales-service", "UP", 42)
    clock.advance(30)

    response = client.get("/status/sales-service")

    assert response.status_code == 200
    assert response.json() == {
        "imeStoritve": "sales-service",
        "status": "UP",
        "zadnjiHeartbeat": "2026-12-21T10:00:00Z",
        "odzivniCasMs": 42,
        "zadnjiJavljeniStatus": "UP",
        "starostSekund": 30,
        "pragSekund": 90,
    }


def test_expected_service_without_heartbeat_has_details_and_empty_history(client, clock):
    detail = client.get("/status/log-service")
    history = client.get("/heartbeats/log-service")

    assert detail.status_code == 200
    assert detail.json()["status"] == "DOWN"
    assert detail.json()["zadnjiHeartbeat"] is None
    assert detail.json()["starostSekund"] is None
    assert history.status_code == 200
    assert history.json() == {"items": [], "total": 0, "limit": 100, "offset": 0}


def test_unknown_service_is_404(client, clock):
    for path in ("/status/unknown-service", "/heartbeats/unknown-service"):
        response = client.get(path)

        assert response.status_code == 404
        assert response.json()["code"] == "SERVICE_NOT_FOUND"


def test_history_is_newest_first_and_paged(client, clock):
    for ms in (1, 2, 3):
        send(client, "gateway", "UP", ms)
        clock.advance(30)

    page = client.get("/heartbeats/gateway?limit=2&offset=0").json()
    rest = client.get("/heartbeats/gateway?limit=2&offset=2").json()

    assert [h["odzivniCasMs"] for h in page["items"]] == [3, 2]
    assert [h["odzivniCasMs"] for h in rest["items"]] == [1]
    assert page["total"] == 3
    assert (page["limit"], page["offset"]) == (2, 0)
