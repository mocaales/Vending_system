"""Beleženje po pogodbi (docs/03 §12): vrstica, JSON zapis in zaščita pred log injection."""

import logging
import re

import pytest
from app.core import logs

SERVICE = "inventory-service"
LINE = re.compile(
    r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,\d{3} (INFO|WARN|ERROR|DEBUG) \S+"
    rf" Correlation: \S+ \[{SERVICE} [^\]]+\] - .+$"
)


class Collect(logging.Handler):
    """Zbere vrstice (enako kot stdout) in JSON zapise (enako kot RabbitMQ)."""

    def __init__(self):
        super().__init__()
        self.lines = []
        self.entries = []

    def emit(self, record):
        self.lines.append(self.format(record))
        self.entries.append(logs.to_entry(record, SERVICE))


@pytest.fixture
def logged():
    root = logging.getLogger()
    stdout = next(h for h in root.handlers if isinstance(h.formatter, logs.LineFormatter))
    collect = Collect()
    collect.setFormatter(stdout.formatter)
    root.addHandler(collect)
    yield collect
    root.removeHandler(collect)


def access_line(logged, path):
    return next(line for line in logged.lines if f"{path} ->" in line)


def test_request_line_matches_contract(client, logged):
    client.get("/test/items?limit=5", headers={"X-Trace-Id": "abc"})

    line = access_line(logged, "/test/items")
    assert LINE.match(line)
    expected = " INFO http://testserver/test/items Correlation: abc [inventory-service app.request]"
    assert expected in line
    assert re.search(r"- GET /test/items -> 200 \(\d+ ms\)$", line)


def test_record_has_method_url_and_correlation(client, logged):
    client.post("/test/items", json={"name": "x"}, headers={"X-Trace-Id": "abc"})

    entry = next(e for e in logged.entries if e["logger"] == "app.request")
    assert entry["service"] == SERVICE
    assert entry["level"] == "INFO"
    assert entry["method"] == "POST"
    assert entry["url"] == "http://testserver/test/items"
    assert entry["correlationId"] == "abc"
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", entry["timestamp"])
    assert entry["line"] == logged.lines[logged.entries.index(entry)]


def test_record_outside_request_has_no_url_or_correlation(logged):
    logging.getLogger("app.test").warning("hello")

    assert logged.entries[-1]["method"] is None
    assert logged.entries[-1]["url"] is None
    assert logged.entries[-1]["correlationId"] is None
    assert logged.lines[-1].endswith(" WARN - Correlation: - [inventory-service app.test] - hello")


def test_level_follows_status(client, logged):
    client.get("/test/conflict")
    client.get("/test/crash")
    client.get("/test/missing")

    assert " WARN " in access_line(logged, "/test/conflict")
    assert " ERROR " in access_line(logged, "/test/crash")
    assert " INFO " in access_line(logged, "/test/missing")  # 404 je pričakovan odgovor


def test_health_is_not_logged_at_info(client, logged):
    client.get("/health/live")

    assert not any("/health/live" in line for line in logged.lines)


def test_newline_does_not_split_line(client, logged):
    client.get("/test/items%0A2026-01-01 00:00:00,000 ERROR fake")

    line = access_line(logged, "fake")
    assert "\n" not in line
    assert LINE.match(line)


def test_control_characters_are_replaced(logged):
    logging.getLogger("app.test").warning("a\r\nb\u2028c")

    assert logged.lines[-1].endswith("] - a  b c")


def test_message_is_cut_to_4000_characters(logged):
    logging.getLogger("app.test").info("x" * 5000)

    assert len(logged.entries[-1]["message"]) == 4000


def test_tokens_and_query_are_not_logged(client, logged):
    client.get(
        "/test/sales-only?email=ana@example.com",
        headers={"X-Service-Token": "sales-token", "Authorization": "Bearer secret-jwt"},
    )

    text = "\n".join(logged.lines)
    assert "/test/sales-only" in text
    for secret in ("sales-token", "secret-jwt", "ana@example.com"):
        assert secret not in text
