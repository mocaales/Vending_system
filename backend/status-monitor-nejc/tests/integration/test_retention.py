"""Brisanje zapisov, starejših od HISTORY_DAYS: ob zagonu in nato največ enkrat na uro."""

from datetime import timedelta

from app.domain.heartbeats import Retention
from app.repository.models import Heartbeat
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session
from tests.integration.conftest import START


def add(session: Session, days_ago: float) -> None:
    received = START - timedelta(days=days_ago)
    session.add(
        Heartbeat(ime_storitve="gateway", status="UP", odzivni_cas_ms=1, prejet_ob=received)
    )
    session.commit()


def count(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(Heartbeat))


def test_old_heartbeats_are_deleted(engine):
    retention = Retention()
    with Session(engine) as session:
        add(session, 8)
        add(session, 6)

        assert retention.run_if_due(session, START) == 1
        assert count(session) == 1


def test_retention_runs_at_most_once_per_hour(engine):
    retention = Retention()
    with Session(engine) as session:
        retention.run_if_due(session, START)
        add(session, 8)

        assert retention.run_if_due(session, START + timedelta(minutes=59)) == 0
        assert retention.run_if_due(session, START + timedelta(minutes=61)) == 1


def test_post_runs_the_retention(client, clock, engine):
    from app.api.heartbeats import retention

    retention.last_run = None
    with Session(engine) as session:
        add(session, 30)

    client.post(
        "/heartbeats",
        json={"imeStoritve": "gateway", "status": "UP", "odzivniCasMs": 1},
        headers={"X-Heartbeat-Key": "test-heartbeat-key"},
    )

    with engine.connect() as connection:
        assert connection.scalar(text("SELECT count(*) FROM heartbeat")) == 1
