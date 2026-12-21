"""Nastavitve iz okolja (issue #222)."""

import pytest
from app.core import config


def test_neon_url_gets_the_psycopg_driver(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@ep-x.eu.aws.neon.tech/db?sslmode=require")

    assert config.database_url() == (
        "postgresql+psycopg://u:p@ep-x.eu.aws.neon.tech/db?sslmode=require"
    )


def test_url_with_driver_stays_the_same(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@db/monitor")

    assert config.database_url() == "postgresql+psycopg://u:p@db/monitor"


def test_monitor_needs_the_key(monkeypatch):
    monkeypatch.delenv("HEARTBEAT_API_KEY", raising=False)

    with pytest.raises(RuntimeError, match="HEARTBEAT_API_KEY"):
        config.heartbeat_api_key()


def test_defaults(monkeypatch):
    for name in ("EXPECTED_SERVICES", "DOWN_AFTER_SECONDS", "HISTORY_DAYS", "CORS_ORIGINS"):
        monkeypatch.delenv(name, raising=False)

    assert config.expected_services() == [
        "gateway",
        "inventory-service",
        "log-service",
        "machine-service",
        "monitoring-service",
        "product-service",
        "sales-service",
    ]
    assert config.down_after_seconds() == 90
    assert config.history_days() == 7
    assert config.cors_origins() == [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://localhost:5443",
    ]


def test_expected_services_from_environment(monkeypatch):
    monkeypatch.setenv("EXPECTED_SERVICES", " gateway, sales-service ,,")

    assert config.expected_services() == ["gateway", "sales-service"]


def test_cors_star_is_not_allowed(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "*")

    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        config.cors_origins()
