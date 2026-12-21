"""Pravilo stanja (docs/03 §13.3): izračuna se ob branju iz zadnjega heartbeata."""

from datetime import datetime

from app.repository.models import Heartbeat


def service_state(
    latest: Heartbeat | None, now: datetime, threshold: int
) -> tuple[str, int | None]:
    """Vrne (status, starost v celih sekundah).

    DOWN, če heartbeata še ni bilo, če je zadnji starejši od praga ali če je javil DOWN.
    """
    if latest is None:
        return "DOWN", None
    age = (now - latest.prejet_ob).total_seconds()
    if latest.status == "DOWN" or age > threshold:
        return "DOWN", int(age)
    return "UP", int(age)
