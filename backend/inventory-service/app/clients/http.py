"""Skupni del odjemalcev za druge storitve: notranji žeton, X-Trace-Id in časovna omejitev."""

import logging
import time

import httpx

from app.core.errors import ApiError
from app.core.trace import TRACE_HEADER, current_trace_id

logger = logging.getLogger("app.clients")


class ServiceClient:
    def __init__(
        self, name: str, base_url: str, token: str, transport: httpx.BaseTransport | None = None
    ):
        # Ena povezava za vse klice; transport v testih nadomesti pravo storitev (MockTransport).
        self.name = name
        self.http = httpx.Client(
            base_url=base_url,
            headers={"X-Service-Token": token},
            timeout=3.0,
            transport=transport,
        )

    def get_or_none(self, path: str) -> dict | None:
        """GET zapisa; 404 vrne None. Če storitev ne odgovori pravilno: 503 (odjemalec ponovi)."""
        start = time.perf_counter()
        try:
            response = self.http.get(path, headers={TRACE_HEADER: current_trace_id()})
            self.log_call("GET", path, response.status_code, start)
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError) as error:
            self.log_failure("GET", path, error, start)
            raise ApiError(
                503, "DEPENDENCY_UNAVAILABLE", f"{self.name} is not reachable."
            ) from None

    def post(self, path: str, body: dict) -> int | None:
        """POST brez dviga napake: vrne statusno kodo ali None, če storitev ni dosegljiva."""
        start = time.perf_counter()
        try:
            response = self.http.post(path, json=body, headers={TRACE_HEADER: current_trace_id()})
            self.log_call("POST", path, response.status_code, start)
            return response.status_code
        except httpx.HTTPError as error:
            self.log_failure("POST", path, error, start)
            return None

    def log_call(self, method: str, path: str, status: int, start: float) -> None:
        """Cilj, status in trajanje klica (docs/03 §12); 5xx je opozorilo."""
        level = logging.WARNING if status >= 500 else logging.INFO
        logger.log(level, "%s %s %s -> %s (%d ms)", self.name, method, path, status, ms(start))

    def log_failure(self, method: str, path: str, error: Exception, start: float) -> None:
        logger.warning(
            "%s %s %s failed: %s (%d ms)", self.name, method, path, type(error).__name__, ms(start)
        )


def ms(start: float) -> int:
    """Milisekunde od `start` (time.perf_counter)."""
    return round((time.perf_counter() - start) * 1000)
