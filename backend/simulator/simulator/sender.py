"""Pošiljanje dogodkov na gateway iz trajne vrste; neposlani se ponovijo z istim ID-jem."""

import logging
from datetime import UTC, datetime, timedelta

import httpx

from simulator.queue import EventQueue

SALES_PATH = "/api/v1/device/sales"
MEASUREMENTS_PATH = "/api/v1/device/measurements"

# Zamik med poskusi po neuspehu: 1 s, 2 s, 4 s ... največ 60 s (docs/01 §5.1).
FIRST_DELAY_SECONDS = 1
MAX_DELAY_SECONDS = 60

logger = logging.getLogger("simulator")


def should_retry(status: int | None) -> bool:
    """Gateway ali storitev trenutno ne more sprejeti (brez odgovora, 429 ali 5xx): ponovi.
    Ostali 4xx (400, 401, 403, 409, 422) so trajna zavrnitev, ponovitev ne bi pomagala."""
    return status is None or status == 429 or status >= 500


class Sender:
    def __init__(self, http: httpx.Client, queue: EventQueue):
        self.http = http
        self.queue = queue
        self.failures = 0  # zaporedni neuspešni poskusi
        self.last_attempt: datetime | None = None
        self.retry_at: datetime | None = None  # pred tem časom se ne pošilja

    @property
    def pending(self) -> list[tuple[str, str, dict]]:
        return [(path, key, event) for _, path, key, event in self.queue.pending()]

    def add(self, path: str, machine_key: str, event: dict) -> None:
        """Dogodek se zapiše na disk, še preden se prvič pošlje."""
        self.queue.add(path, machine_key, event)

    def flush(self, now: datetime | None = None) -> None:
        """Pošlje dogodke po vrsti. 2xx in trajno zavrnjeni odidejo iz vrste. Ob napaki, ki jo
        je vredno ponoviti, ostane ta in vsi za njim; naslednji poskus je po zamiku."""
        now = now or datetime.now(UTC)
        if self.retry_at and now < self.retry_at:
            return
        for event_id, path, machine_key, event in self.queue.pending():
            status = self.post(path, machine_key, event)
            if should_retry(status):
                self.wait_after_failure(now, path, status)
                return
            if status >= 400:
                logger.warning("%s rejected with %s: %s", path, status, event)
            else:
                logger.info("%s -> %s", path, status)
            self.queue.remove(event_id)
        self.failures = 0
        self.retry_at = None

    def wait_after_failure(self, now: datetime, path: str, status: int | None) -> None:
        self.failures += 1
        delay = min(FIRST_DELAY_SECONDS * 2 ** (self.failures - 1), MAX_DELAY_SECONDS)
        self.last_attempt = now
        self.retry_at = now + timedelta(seconds=delay)
        logger.warning(
            "%s not delivered (%s), %d event(s) wait, retry in %d s",
            path,
            status or "no connection",
            len(self.queue.pending()),
            delay,
        )

    def post(self, path: str, machine_key: str, event: dict) -> int | None:
        """Statusna koda ali None, če gateway ni dosegljiv."""
        try:
            response = self.http.post(path, json=event, headers={"X-Machine-Key": machine_key})
            return response.status_code
        except httpx.HTTPError:
            return None
