"""Heartbeat (docs/03 §13.4): storitev vsakih 30 s javi vsem monitorjem v oblaku, da deluje.

Modul je enak v product-service, inventory-service in log-service.
"""

import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

import httpx
from sqlalchemy import Engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import heartbeat_settings
from app.core.database import get_engine

TIMEOUT_SECONDS = 10
MAX_RESPONSE_MS = 600_000
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "host.docker.internal"}

logger = logging.getLogger("app.heartbeat")


def monitor_urls(urls: dict[str, str]) -> dict[str, str]:
    """Ime monitorja -> naslov POST /heartbeats. Prazen naslov se preskoči.

    Ključ gre v glavi, zato javni monitor potrebuje https; http je dovoljen samo za lokalnega.
    Opozorilo vsebuje samo ime monitorja, ne naslova in ne ključa.
    """
    result = {}
    for name, url in urls.items():
        url = url.strip().rstrip("/")
        if not url:
            continue
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            logger.warning("Heartbeat to '%s' skipped: invalid URL", name)
        elif parts.scheme == "http" and not is_local(parts.hostname):
            logger.warning("Heartbeat to '%s' skipped: a public monitor needs https", name)
        else:
            result[name] = url + "/heartbeats"
    return result


def is_local(host: str) -> bool:
    """Lokalni monitor: znana lokalna imena, 127.x ali ime brez pike (zabojnik v Compose)."""
    return host in LOCAL_HOSTS or host.startswith("127.") or not ("." in host or ":" in host)


class HeartbeatSender:
    """En cikel: izmeri SELECT 1 v lastni bazi in pošlje isto telo vsem monitorjem hkrati."""

    def __init__(
        self,
        service: str,
        monitors: dict[str, str],
        key: str,
        engine: Engine,
        timeout: float = TIMEOUT_SECONDS,
    ):
        self.service = service
        self.monitors = monitors
        self.key = key
        self.engine = engine
        self.client = httpx.Client(timeout=timeout)
        self.failing: set[str] = set()  # monitorji, katerih napaka je že zapisana

    def run(self, stop: threading.Event, interval: float) -> None:
        """Takoj po zagonu in nato vsakih `interval` sekund, dokler `stop` ni nastavljen."""
        while True:
            try:
                self.run_cycle()
            except Exception as error:  # nit se ne sme končati; naslednji cikel je ponovitev
                logger.warning("Heartbeat cycle failed: %s", type(error).__name__)
            if stop.wait(interval):
                return

    def run_cycle(self) -> None:
        status, ms = self.measure()
        body = {"imeStoritve": self.service, "status": status, "odzivniCasMs": ms}
        with ThreadPoolExecutor(max_workers=max(len(self.monitors), 1)) as pool:
            sent = [pool.submit(self.send, name, url, body) for name, url in self.monitors.items()]
        for each in sent:
            each.result()  # nepričakovana napaka gre v run() in se zapiše

    def measure(self) -> tuple[str, int]:
        """UP, če lastna baza odgovori na SELECT 1, sicer DOWN; čas v milisekundah."""
        started = time.monotonic()
        try:
            with self.engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            status = "UP"
        except SQLAlchemyError:
            status = "DOWN"
        ms = int((time.monotonic() - started) * 1000)
        return status, min(ms, MAX_RESPONSE_MS)

    def send(self, name: str, url: str, body: dict) -> None:
        """Ena zahteva brez ponavljanja; v dnevnik gre samo sprememba (napaka ali obnova)."""
        try:
            response = self.client.post(url, json=body, headers={"X-Heartbeat-Key": self.key})
            ok, detail = response.is_success, f"HTTP {response.status_code}"
        except httpx.HTTPError as error:
            ok, detail = False, type(error).__name__

        if ok and name in self.failing:
            self.failing.discard(name)
            logger.info("Heartbeat to '%s' recovered", name)
        elif not ok and name not in self.failing:
            self.failing.add(name)
            logger.warning("Heartbeat to '%s' failed: %s", name, detail)


def start_heartbeat(service: str) -> threading.Event | None:
    """Zažene nit pošiljatelja; vrne dogodek za ustavitev ali None, če je pošiljanje izklopljeno."""
    # httpx na INFO zapiše vsako zahtevo; heartbeat ne sme polniti dnevnika.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    settings = heartbeat_settings()
    if not any(url.strip() for url in settings["urls"].values()):
        return None
    if not settings["key"]:
        logger.warning("Heartbeat is off: a monitor URL is set but HEARTBEAT_API_KEY is empty")
        return None
    monitors = monitor_urls(settings["urls"])
    if not monitors:
        return None

    sender = HeartbeatSender(service, monitors, settings["key"], get_engine())
    stop = threading.Event()
    threading.Thread(
        target=sender.run, args=(stop, settings["interval"]), name="heartbeat", daemon=True
    ).start()
    logger.info("Heartbeat started for %d monitor(s)", len(monitors))
    return stop
