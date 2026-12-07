"""Pravilo poteka B4: zaloga je potekla, ko je lokalni datum v Ljubljani po expiryDate."""

from datetime import UTC, date, datetime

from app.domain.expiry import LJUBLJANA, daily_refresh_due, is_expired, local_today

EXPIRY = date(2026, 11, 30)


def test_valid_until_end_of_expiry_day_in_winter():
    # 22:59 UTC je pozimi (UTC+1) še 23:59 v Ljubljani na dan poteka.
    assert not is_expired(EXPIRY, datetime(2026, 11, 30, 22, 59, tzinfo=UTC))


def test_expired_after_local_midnight_in_winter():
    # 23:00 UTC je pozimi že 00:00 naslednji dan v Ljubljani.
    assert is_expired(EXPIRY, datetime(2026, 11, 30, 23, 0, tzinfo=UTC))


def test_summer_time_is_two_hours_ahead():
    # Poleti (UTC+2) je 22:00 UTC že polnoč naslednjega dne.
    assert local_today(datetime(2026, 7, 14, 21, 59, tzinfo=UTC)) == date(2026, 7, 14)
    assert local_today(datetime(2026, 7, 14, 22, 0, tzinfo=UTC)) == date(2026, 7, 15)


def test_not_expired_before_expiry_day():
    assert not is_expired(EXPIRY, datetime(2026, 11, 1, 12, 0, tzinfo=UTC))


def ljubljana(year, month, day, hour, minute):
    """Lokalni čas v Ljubljani kot UTC (testi pozimi, UTC+1, razen kjer je navedeno)."""
    return datetime(year, month, day, hour, minute, tzinfo=LJUBLJANA).astimezone(UTC)


def test_daily_refresh_runs_after_five_past_midnight():
    yesterday = date(2026, 12, 7)
    assert not daily_refresh_due(yesterday, ljubljana(2026, 12, 8, 0, 4))
    assert daily_refresh_due(yesterday, ljubljana(2026, 12, 8, 0, 5))


def test_daily_refresh_runs_once_per_day():
    today = date(2026, 12, 8)
    assert not daily_refresh_due(today, ljubljana(2026, 12, 8, 15, 0))


def test_daily_refresh_runs_after_start():
    # Storitev je ob 00:05 morda ne tekla, zato preračuna ob prvem prehodu po zagonu.
    assert daily_refresh_due(None, ljubljana(2026, 12, 8, 15, 0))


def test_daily_refresh_on_summer_time_change():
    # 28. 3. 2027 se ura premakne naprej; 00:05 v Ljubljani je še 23:05 UTC prejšnjega dne.
    assert daily_refresh_due(date(2027, 3, 27), datetime(2027, 3, 27, 23, 5, tzinfo=UTC))
