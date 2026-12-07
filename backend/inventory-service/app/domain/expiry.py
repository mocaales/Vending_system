"""Kdaj je zaloga potekla (B4, docs/01 §6.4).

Zaloga je potekla, ko je lokalni datum v Europe/Ljubljana po `expiryDate`; izdelek velja do
konca dneva poteka.
"""

from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

LJUBLJANA = ZoneInfo("Europe/Ljubljana")


def local_today(now: datetime | None = None) -> date:
    """Današnji datum v Ljubljani; `now` (v UTC) nastavijo testi."""
    return (now or datetime.now(UTC)).astimezone(LJUBLJANA).date()


def is_expired(expiry_date: date, now: datetime | None = None) -> bool:
    return local_today(now) > expiry_date


def daily_refresh_due(last_day: date | None, now: datetime) -> bool:
    """Dnevni preračun EXPIRING_SOON: enkrat na lokalni dan od 00:05 (in takoj po zagonu)."""
    local = now.astimezone(LJUBLJANA)
    return local.date() != last_day and local.time() >= time(0, 5)
