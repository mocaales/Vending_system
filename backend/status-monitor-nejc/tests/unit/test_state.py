"""Pravilo stanja (docs/03 §13.3) z nadzorovano uro."""

from datetime import UTC, datetime, timedelta

from app.domain.status import service_state
from app.repository.models import Heartbeat

NOW = datetime(2026, 12, 21, 10, 0, 0, tzinfo=UTC)


def heartbeat(status: str, seconds_ago: float) -> Heartbeat:
    received = NOW - timedelta(seconds=seconds_ago)
    return Heartbeat(ime_storitve="gateway", status=status, odzivni_cas_ms=5, prejet_ob=received)


def test_service_without_heartbeat_is_down():
    assert service_state(None, NOW, 90) == ("DOWN", None)


def test_up_until_the_threshold_and_down_after_it():
    assert service_state(heartbeat("UP", 0), NOW, 90) == ("UP", 0)
    assert service_state(heartbeat("UP", 90), NOW, 90) == ("UP", 90)
    assert service_state(heartbeat("UP", 90.5), NOW, 90) == ("DOWN", 90)
    assert service_state(heartbeat("UP", 300), NOW, 90) == ("DOWN", 300)


def test_reported_down_is_down_at_once():
    assert service_state(heartbeat("DOWN", 0), NOW, 90) == ("DOWN", 0)
