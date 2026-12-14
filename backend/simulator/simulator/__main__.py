"""Zagon: python -m simulator [--machine MB-FERI] [--temperature 9] [--offline-after 60 ...]."""

import logging
import sys
import tempfile
import time
from datetime import UTC, datetime
from pathlib import Path

import httpx

from simulator import logs
from simulator.config import (
    ConfigError,
    load_machines,
    log_level,
    parse_settings,
    rabbitmq_log_settings,
)
from simulator.device import Simulator
from simulator.queue import EventQueue
from simulator.sender import Sender

# Zabojnik je zdrav, dokler se ta datoteka osvežuje (healthcheck v docker-compose.yml).
HEARTBEAT = Path(tempfile.gettempdir()) / "simulator-heartbeat"


def main(argv: list[str] | None = None) -> int:
    # vrstica po pogodbi (docs/03 §12); httpx utiša logs.configure, vsak dogodek se izpiše enkrat
    logs.configure("simulator", log_level(), rabbitmq_log_settings())
    settings = parse_settings(argv)
    try:
        machines = load_machines(settings.machines_file, settings.machine, settings.key)
    except ConfigError as error:
        print(error)
        return 1

    codes = ", ".join(machine["code"] for machine in machines)
    logging.info("Simulating %s via %s", codes, settings.gateway)
    queue = EventQueue(settings.queue_file)
    if waiting := len(queue.pending()):  # dogodki, ki pred ustavitvijo niso bili sprejeti
        logging.info("%d undelivered event(s) from %s will be sent", waiting, settings.queue_file)
    with httpx.Client(base_url=settings.gateway, timeout=5.0) as http:
        simulator = Simulator(machines, Sender(http, queue), settings, datetime.now(UTC))
        try:
            while True:
                simulator.step(datetime.now(UTC))
                HEARTBEAT.touch()
                time.sleep(1)
        except KeyboardInterrupt:
            return 0


if __name__ == "__main__":
    sys.exit(main())
