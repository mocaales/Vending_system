"""Heartbeat monitorjem (docs/03 §13.4, issue #228). Monitorji so nadomestni strežniki na 127.0.0.1.

Datoteka je enaka v product-service, inventory-service in log-service.
"""

import json
import logging
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from app.core import heartbeat
from app.core.heartbeat import HeartbeatSender, monitor_urls, start_heartbeat
from sqlalchemy import create_engine

KEY = "test-heartbeat-key"
UP_ENGINE = create_engine("sqlite://")  # SELECT 1 uspe
DOWN_ENGINE = create_engine(  # nihče ne posluša: SELECT 1 ne uspe
    "postgresql+psycopg://user:pass@127.0.0.1:1/none", connect_args={"connect_timeout": 1}
)


class Monitor:
    """Nadomestni monitor: zapomni si prejete zahteve in vrne `status` po `delay` sekundah."""

    def __init__(self, status: int = 201, delay: float = 0):
        self.status = status
        self.delay = delay
        self.received: list[tuple[str, dict, dict]] = []
        monitor = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                monitor.received.append((self.path, dict(self.headers), body))
                time.sleep(monitor.delay)
                self.send_response(monitor.status)
                self.send_header("Content-Length", "0")
                self.end_headers()

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, args=(0.05,), daemon=True).start()


@pytest.fixture
def monitor():
    started = []

    def start(**kwargs) -> Monitor:
        started.append(Monitor(**kwargs))
        return started[-1]

    yield start
    for each in started:
        each.server.shutdown()


@pytest.fixture
def no_heartbeat_env(monkeypatch):
    for name in ("ALES", "NEJC", "DARKO"):
        monkeypatch.delenv(f"HEARTBEAT_URL_{name}", raising=False)
    monkeypatch.delenv("HEARTBEAT_API_KEY", raising=False)


def warnings(caplog) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING]


def test_every_configured_monitor_gets_the_heartbeat(monitor):
    ales, nejc = monitor(), monitor()
    sender = HeartbeatSender(
        "product-service", monitor_urls({"ales": ales.url, "nejc": nejc.url}), KEY, UP_ENGINE
    )

    sender.run_cycle()

    for each in (ales, nejc):
        [(path, headers, body)] = each.received
        assert path == "/heartbeats"
        assert headers["X-Heartbeat-Key"] == KEY
        assert headers["Content-Type"] == "application/json"
        assert set(body) == {"imeStoritve", "status", "odzivniCasMs"}
        assert (body["imeStoritve"], body["status"]) == ("product-service", "UP")
        assert isinstance(body["odzivniCasMs"], int)
        assert 0 <= body["odzivniCasMs"] <= 600000


def test_empty_url_is_skipped():
    urls = {"ales": "", "nejc": "https://monitor.example.com/", "darko": "  "}

    assert monitor_urls(urls) == {"nejc": "https://monitor.example.com/heartbeats"}


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://[::1]:8000",
        "http://host.docker.internal:8000",
        "http://status-monitor:8000",
    ],
)
def test_http_is_allowed_for_a_local_monitor(url):
    assert monitor_urls({"nejc": url}) == {"nejc": url + "/heartbeats"}


def test_public_http_is_skipped_with_one_warning(caplog):
    caplog.set_level(logging.INFO)

    assert monitor_urls({"ales": "http://monitor.example.com"}) == {}
    assert warnings(caplog) == ["Heartbeat to 'ales' skipped: a public monitor needs https"]
    assert "monitor.example.com" not in caplog.text


def test_invalid_url_is_skipped(caplog):
    assert monitor_urls({"darko": "ftp://monitor.example.com", "nejc": "monitor"}) == {}
    assert len(warnings(caplog)) == 2


def test_failing_monitor_does_not_stop_the_others(monitor):
    broken, hanging, working = monitor(status=500), monitor(delay=3), monitor()
    urls = {"ales": broken.url, "darko": hanging.url, "nejc": working.url}
    sender = HeartbeatSender("product-service", monitor_urls(urls), KEY, UP_ENGINE, timeout=0.5)

    started = time.monotonic()
    sender.run_cycle()

    assert len(working.received) == 1
    assert len(broken.received) == 1
    assert time.monotonic() - started < 2  # monitorji dobijo heartbeat hkrati, ne drug za drugim


def test_unreachable_database_sends_down(monitor):
    nejc = monitor()
    sender = HeartbeatSender("product-service", monitor_urls({"nejc": nejc.url}), KEY, DOWN_ENGINE)

    sender.run_cycle()

    assert nejc.received[0][2]["status"] == "DOWN"


def test_only_changes_are_logged_and_never_the_key(monitor, caplog):
    caplog.set_level(logging.INFO)
    nejc = monitor(status=500)
    sender = HeartbeatSender("product-service", monitor_urls({"nejc": nejc.url}), KEY, UP_ENGINE)

    sender.run_cycle()
    sender.run_cycle()
    nejc.status = 201
    sender.run_cycle()
    sender.run_cycle()

    assert warnings(caplog) == ["Heartbeat to 'nejc' failed: HTTP 500"]
    recovered = [r.getMessage() for r in caplog.records if r.levelno == logging.INFO]
    assert recovered == ["Heartbeat to 'nejc' recovered"]
    assert KEY not in caplog.text
    assert nejc.url not in caplog.text


def test_unexpected_error_does_not_end_the_thread(monkeypatch):
    sender = HeartbeatSender("product-service", {}, KEY, UP_ENGINE)
    cycles = []

    def cycle():
        cycles.append(1)
        if len(cycles) == 1:
            raise RuntimeError("boom")

    monkeypatch.setattr(sender, "run_cycle", cycle)
    stop = threading.Event()
    thread = threading.Thread(target=sender.run, args=(stop, 0.01), daemon=True)
    thread.start()
    time.sleep(0.2)
    stop.set()
    thread.join(1)

    assert len(cycles) >= 2
    assert not thread.is_alive()


def test_without_monitors_nothing_starts(no_heartbeat_env):
    assert start_heartbeat("product-service") is None


def test_url_without_key_turns_sending_off(no_heartbeat_env, monkeypatch, caplog):
    monkeypatch.setenv("HEARTBEAT_URL_NEJC", "https://monitor.example.com")

    assert start_heartbeat("product-service") is None
    [warning] = warnings(caplog)
    assert warning.startswith("Heartbeat is off") and "HEARTBEAT_API_KEY" in warning


def test_started_sender_reports_at_once_and_stops(no_heartbeat_env, monkeypatch, monitor):
    nejc = monitor()
    monkeypatch.setenv("HEARTBEAT_URL_NEJC", nejc.url)
    monkeypatch.setenv("HEARTBEAT_API_KEY", KEY)
    monkeypatch.setattr(heartbeat, "get_engine", lambda: UP_ENGINE)

    stop = start_heartbeat("product-service")
    deadline = time.monotonic() + 5
    while not nejc.received and time.monotonic() < deadline:
        time.sleep(0.05)
    stop.set()

    assert nejc.received[0][2]["imeStoritve"] == "product-service"
