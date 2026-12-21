"""Trenutni čas monitorja. Testi ga zamenjajo z nadzorovano uro (dependency_overrides)."""

from datetime import UTC, datetime


def utc_now() -> datetime:
    return datetime.now(UTC)
