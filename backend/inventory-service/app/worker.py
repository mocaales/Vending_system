"""Delavec v ozadju (Polling Publisher): vsake 2 s pošlje čakajoča poročila za Monitoring.

Enkrat na dan (od 00:05 v Ljubljani in takoj po zagonu) preračuna še EXPIRING_SOON, ker nov dan
spremeni seznam predalov tudi brez spremembe zaloge.
"""

import logging
import threading
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.clients.monitoring import get_monitoring_client
from app.core.database import get_engine
from app.core.trace import end_trace, start_trace
from app.domain.alerts import refresh_expiring, send_pending
from app.domain.expiry import daily_refresh_due, local_today

INTERVAL_SECONDS = 2

logger = logging.getLogger("app.worker")


def start_alert_worker() -> threading.Event:
    """Zažene nit delavca; vrne dogodek, ki ga ob zaustavitvi storitve ustavi."""
    stop = threading.Event()
    threading.Thread(target=_run, args=(stop,), name="alert-outbox", daemon=True).start()
    return stop


def _run(stop: threading.Event) -> None:
    last_refresh = None  # lokalni dan zadnjega dnevnega preračuna
    while not stop.wait(INTERVAL_SECONDS):
        token = start_trace(None)  # vsak prehod ima svoj trace id
        try:
            with Session(get_engine()) as session:
                now = datetime.now(UTC)
                if daily_refresh_due(last_refresh, now):
                    refresh_expiring(session, now)
                    last_refresh = local_today(now)
                send_pending(session, get_monitoring_client())
        except Exception:
            logger.exception("Alert outbox pass failed")  # npr. baza ni dosegljiva
        finally:
            end_trace(token)
