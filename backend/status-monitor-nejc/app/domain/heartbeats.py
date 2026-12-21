"""Shranjevanje in branje heartbeatov ter brisanje stare zgodovine."""

from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.core.config import history_days
from app.repository.models import Heartbeat


def record(session: Session, name: str, status: str, ms: int, now: datetime) -> Heartbeat:
    """Shrani heartbeat; čas prejema določi monitor (now), ne pošiljatelj."""
    heartbeat = Heartbeat(ime_storitve=name, status=status, odzivni_cas_ms=ms, prejet_ob=now)
    session.add(heartbeat)
    session.commit()
    return heartbeat


def latest_per_service(session: Session) -> dict[str, Heartbeat]:
    """Zadnji heartbeat vsake storitve z eno poizvedbo (DISTINCT ON)."""
    query = (
        select(Heartbeat)
        .ext(distinct_on(Heartbeat.ime_storitve))
        .order_by(Heartbeat.ime_storitve, Heartbeat.prejet_ob.desc(), Heartbeat.id.desc())
    )
    return {heartbeat.ime_storitve: heartbeat for heartbeat in session.scalars(query)}


def latest(session: Session, name: str) -> Heartbeat | None:
    query = (
        select(Heartbeat)
        .where(Heartbeat.ime_storitve == name)
        .order_by(Heartbeat.prejet_ob.desc(), Heartbeat.id.desc())
        .limit(1)
    )
    return session.scalar(query)


def history(session: Session, name: str, limit: int, offset: int) -> tuple[list[Heartbeat], int]:
    """Ena stran zgodovine (najnovejši najprej) in skupno število zapisov storitve."""
    where = Heartbeat.ime_storitve == name
    query = (
        select(Heartbeat)
        .where(where)
        .order_by(Heartbeat.prejet_ob.desc(), Heartbeat.id.desc())
        .limit(limit)
        .offset(offset)
    )
    total = session.scalar(select(func.count()).select_from(Heartbeat).where(where))
    return list(session.scalars(query)), total


class Retention:
    """Briše zapise, starejše od HISTORY_DAYS: ob prvem klicu in nato največ enkrat na uro."""

    EVERY = timedelta(hours=1)

    def __init__(self):
        self.last_run: datetime | None = None

    def run_if_due(self, session: Session, now: datetime) -> int:
        """Vrne število izbrisanih zapisov (0, če brisanje še ni na vrsti)."""
        if self.last_run is not None and now - self.last_run < self.EVERY:
            return 0
        self.last_run = now
        cutoff = now - timedelta(days=history_days())
        result = session.execute(delete(Heartbeat).where(Heartbeat.prejet_ob < cutoff))
        session.commit()
        return result.rowcount
