"""Simulator: dogodki po pogodbi, trajna vrsta neposlanih (#156) in izguba povezave (#30)."""

import json
import logging
import random
import re
import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID

import httpx
import pytest
from simulator.config import ConfigError, load_machines, parse_settings
from simulator.device import Simulator
from simulator.events import measurement_event, sale_event
from simulator.logs import LineFormatter
from simulator.queue import EventQueue
from simulator.sender import MAX_DELAY_SECONDS, MEASUREMENTS_PATH, SALES_PATH, Sender

NOW = datetime(2026, 11, 26, 8, 30, tzinfo=UTC)
SLOT = {
    "slotId": "A1",
    "productId": "c3a8f7d4-12ab-4e55-b6c9-5d0e8a1f2b73",
    "unitPrice": "1.20",
    "currency": "EUR",
}
MACHINE = {
    "machineId": "0d9c4a52-3b1e-4f6a-8c27-91e5a7b3d410",
    "code": "MB-FERI",
    "machineKey": "mk_secret",
    "slots": [SLOT],
}


@pytest.fixture
def gateway(tmp_path):
    """Lažni gateway: zapiše prejete dogodke; `status` je odgovor, `down` pomeni brez odgovora.
    Vrsta pošiljatelja je v datoteki `queue`, kot v zabojniku."""
    fake = {"received": [], "traces": [], "status": 201, "down": False, "reply_trace": None}
    fake["queue"] = tmp_path / "queue.db"

    def handle(request: httpx.Request) -> httpx.Response:
        if fake["down"]:
            raise httpx.ConnectError("gateway is down")
        fake["received"].append(
            (request.url.path, request.headers["X-Machine-Key"], json.loads(request.content))
        )
        fake["traces"].append(request.headers.get("X-Trace-Id"))
        trace_id = fake["reply_trace"] or request.headers.get("X-Trace-Id", "")
        return httpx.Response(fake["status"], json={}, headers={"X-Trace-Id": trace_id})

    fake["http"] = httpx.Client(base_url="http://gateway", transport=httpx.MockTransport(handle))
    fake["sender"] = Sender(fake["http"], EventQueue(fake["queue"]))
    return fake


def later(seconds):
    return NOW + timedelta(seconds=seconds)


def simulator(gateway, **changes):
    settings = parse_settings([])
    for name, value in changes.items():
        setattr(settings, name, value)
    return Simulator([dict(MACHINE)], gateway["sender"], settings, NOW, random.Random(1))


# --- dogodki ---------------------------------------------------------------------------


def test_sale_event_follows_contract():
    event = sale_event(MACHINE["machineId"], SLOT, "CARD", NOW)

    assert UUID(event.pop("saleId"))
    assert event == {
        "machineId": MACHINE["machineId"],
        "slotId": "A1",
        "productId": SLOT["productId"],
        "quantity": 1,
        "unitPricePaid": "1.20",
        "currency": "EUR",
        "paymentMethod": "CARD",
        "occurredAt": "2026-11-26T08:30:00Z",
    }


def test_measurement_event_follows_contract():
    event = measurement_event(MACHINE["machineId"], 4.26, "CLOSED", NOW)

    assert UUID(event.pop("measurementId"))
    assert event == {
        "machineId": MACHINE["machineId"],
        "observedAt": "2026-11-26T08:30:00Z",
        "temperatureC": "4.3",
        "doorState": "CLOSED",
    }


def test_each_event_gets_new_id():
    first = sale_event(MACHINE["machineId"], SLOT, "CASH", NOW)
    second = sale_event(MACHINE["machineId"], SLOT, "CASH", NOW)

    assert first["saleId"] != second["saleId"]


# --- pošiljanje -------------------------------------------------------------------------


def test_delivered_event_leaves_queue(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})

    gateway["sender"].flush()

    assert gateway["received"] == [(SALES_PATH, "mk_secret", {"saleId": "1"})]
    assert gateway["sender"].pending == []


@pytest.mark.parametrize("status", [429, 500, 502, 503, 504])
def test_unavailable_gateway_resends_same_event(gateway, status):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["status"] = status
    gateway["sender"].flush(NOW)
    assert len(gateway["sender"].pending) == 1  # ostane v vrsti

    gateway["status"] = 201
    gateway["sender"].flush(later(1))

    assert [event for _, _, event in gateway["received"]] == [{"saleId": "1"}, {"saleId": "1"}]
    assert gateway["sender"].pending == []


def test_network_error_keeps_all_events_in_order(gateway):
    gateway["sender"].add(MEASUREMENTS_PATH, "mk_secret", {"measurementId": "1"})
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "2"})
    gateway["down"] = True

    gateway["sender"].flush()

    assert [event for _, _, event in gateway["sender"].pending] == [
        {"measurementId": "1"},
        {"saleId": "2"},
    ]


@pytest.mark.parametrize("status", [400, 401, 403, 409, 422])
def test_rejected_event_is_removed_and_logged(gateway, status, caplog):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["status"] = status

    with caplog.at_level(logging.WARNING, logger="simulator"):
        gateway["sender"].flush()

    assert gateway["sender"].pending == []
    assert f"rejected with {status}" in caplog.text


# --- sled X-Trace-Id (#200) ---------------------------------------------------------------

LINE = re.compile(
    r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,\d{3} (INFO|WARN|ERROR|DEBUG) \S+"
    r" Correlation: \S+ \[simulator [^\]]+\] - .+$"
)


def test_event_keeps_its_trace_id_on_retry_and_after_restart(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["status"] = 503
    gateway["sender"].flush(NOW)

    gateway["status"] = 201
    restarted = Sender(gateway["http"], EventQueue(gateway["queue"]))
    restarted.flush(NOW)

    first, second = gateway["traces"]
    assert UUID(first)
    assert second == first


def test_each_event_gets_its_own_trace_id(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "2"})

    gateway["sender"].flush()

    assert len(set(gateway["traces"])) == 2


def test_log_line_has_correlation_and_gateway_url(gateway, caplog):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})

    with caplog.at_level(logging.INFO, logger="simulator"):
        gateway["sender"].flush()

    line = LineFormatter("simulator").format(caplog.records[-1])
    assert LINE.match(line)
    trace_id = gateway["traces"][0]
    assert f" INFO http://gateway{SALES_PATH} Correlation: {trace_id} [simulator " in line


def test_trace_id_returned_by_gateway_is_logged(gateway, caplog):
    gateway["reply_trace"] = "from-gateway"
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})

    with caplog.at_level(logging.INFO, logger="simulator"):
        gateway["sender"].flush()

    assert caplog.records[-1].trace_id == "from-gateway"


def test_rejected_event_body_is_not_logged(gateway, caplog):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "secret-body"})
    gateway["status"] = 422

    with caplog.at_level(logging.INFO, logger="simulator"):
        gateway["sender"].flush()

    assert "secret-body" not in caplog.text


def test_queue_from_older_version_gets_trace_ids(gateway, tmp_path):
    path = tmp_path / "old-queue.db"
    old = sqlite3.connect(path)
    old.execute(
        "CREATE TABLE events ("
        " id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT, machine_key TEXT, body TEXT)"
    )
    old.execute(
        "INSERT INTO events (path, machine_key, body) VALUES (?, ?, ?)",
        (SALES_PATH, "mk_secret", json.dumps({"saleId": "1"})),
    )
    old.commit()
    old.close()

    Sender(gateway["http"], EventQueue(path)).flush()

    assert gateway["received"] == [(SALES_PATH, "mk_secret", {"saleId": "1"})]
    assert re.fullmatch(r"[A-Za-z0-9._-]{1,64}", gateway["traces"][0])


# --- trajna vrsta (#156) -------------------------------------------------------------------


def test_queued_events_are_sent_after_restart_with_same_id(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["sender"].add(MEASUREMENTS_PATH, "mk_secret", {"measurementId": "2"})
    gateway["down"] = True
    gateway["sender"].flush(NOW)

    # proces se ustavi; nov proces odpre isto datoteko vrste
    gateway["down"] = False
    restarted = Sender(gateway["http"], EventQueue(gateway["queue"]))
    restarted.flush(NOW)

    assert gateway["received"] == [
        (SALES_PATH, "mk_secret", {"saleId": "1"}),
        (MEASUREMENTS_PATH, "mk_secret", {"measurementId": "2"}),
    ]
    assert EventQueue(gateway["queue"]).pending() == []


def test_event_is_stored_before_first_send(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})

    # brez flush (npr. proces se ustavi takoj po nastanku dogodka)
    assert [row[3] for row in EventQueue(gateway["queue"]).pending()] == [{"saleId": "1"}]


def test_retry_waits_with_growing_capped_delay(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["status"] = 500

    gateway["sender"].flush(NOW)  # 1. poskus, naslednji čez 1 s
    gateway["sender"].flush(later(0.5))  # še čaka
    gateway["sender"].flush(later(1))  # 2. poskus, naslednji čez 2 s
    gateway["sender"].flush(later(2))  # še čaka
    gateway["sender"].flush(later(3))  # 3. poskus

    assert len(gateway["received"]) == 3
    for _ in range(20):
        gateway["sender"].flush(gateway["sender"].retry_at)
    assert gateway["sender"].retry_at - gateway["sender"].last_attempt == timedelta(
        seconds=MAX_DELAY_SECONDS
    )


def test_success_resets_delay(gateway):
    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "1"})
    gateway["status"] = 500
    gateway["sender"].flush(NOW)
    gateway["status"] = 201
    gateway["sender"].flush(later(1))

    gateway["sender"].add(SALES_PATH, "mk_secret", {"saleId": "2"})
    gateway["sender"].flush(later(1.1))  # brez čakanja

    assert [event for _, _, event in gateway["received"]][-1] == {"saleId": "2"}


# --- zanka simulatorja -------------------------------------------------------------------


def test_first_measurement_immediately_and_sale_after_interval(gateway):
    sim = simulator(gateway, sale_every=30, measurement_every=60)

    sim.step(NOW)
    sim.step(NOW + timedelta(seconds=30))

    paths = [path for path, _, _ in gateway["received"]]
    assert paths == [MEASUREMENTS_PATH, SALES_PATH]
    assert all(key == "mk_secret" for _, key, _ in gateway["received"])


def test_temperature_and_door_from_settings(gateway):
    sim = simulator(gateway, temperature=9.0, door="OPEN")

    sim.step(NOW)

    measurement = gateway["received"][0][2]
    assert 8.7 <= float(measurement["temperatureC"]) <= 9.3
    assert measurement["doorState"] == "OPEN"


def test_connection_loss_queues_events_and_sends_them_later(gateway):
    sim = simulator(gateway, measurement_every=10, offline_after=0, offline_for=25)

    for second in (0, 10, 20):
        sim.step(NOW + timedelta(seconds=second))
    assert gateway["received"] == []
    assert len(sim.sender.pending) == 3

    sim.step(NOW + timedelta(seconds=25))  # povezava je spet na voljo

    assert len(gateway["received"]) == 3
    observed = [event["observedAt"] for _, _, event in gateway["received"]]
    assert observed == sorted(observed)


# --- nastavitve in avtomati --------------------------------------------------------------


@pytest.fixture
def machines_file(tmp_path):
    path = tmp_path / "machines.local.json"
    other = dict(MACHINE, machineId="7c893d84-bdec-44f3-83d1-f5b82aad80c6", code="LJ-CENTER")
    path.write_text(json.dumps({"machines": [MACHINE, other]}), encoding="utf-8")
    return path


def test_loads_all_machines_from_seed_file(machines_file):
    assert [m["code"] for m in load_machines(machines_file)] == ["MB-FERI", "LJ-CENTER"]


def test_selects_one_machine_and_replaces_key(machines_file):
    machines = load_machines(machines_file, "LJ-CENTER", "mk_other")

    assert [(m["code"], m["machineKey"]) for m in machines] == [("LJ-CENTER", "mk_other")]


def test_unknown_machine_or_missing_file(machines_file, tmp_path):
    with pytest.raises(ConfigError):
        load_machines(machines_file, "NI-GA")
    with pytest.raises(ConfigError):
        load_machines(tmp_path / "missing.json")


def test_settings_from_environment_and_command_line(monkeypatch):
    monkeypatch.setenv("SIM_TEMPERATURE", "9.5")
    monkeypatch.setenv("GATEWAY_URL", "http://gateway:8000")
    monkeypatch.setenv("SIM_QUEUE_FILE", "/queue/events.db")

    settings = parse_settings(["--door", "OPEN", "--offline-after", "60", "--offline-for", "400"])

    assert (settings.temperature, settings.door, settings.gateway) == (
        9.5,
        "OPEN",
        "http://gateway:8000",
    )
    assert (settings.offline_after, settings.offline_for) == (60, 400)
    assert settings.queue_file == Path("/queue/events.db")


def test_key_only_with_machine():
    with pytest.raises(SystemExit):
        parse_settings(["--key", "mk_other"])
