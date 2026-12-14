"""Sled zahteve (X-Trace-Id): prebere se iz glave ali ustvari in se izpiše v vsak zapis dnevnika."""

import logging
import re
from contextvars import ContextVar, Token
from typing import NamedTuple
from uuid import uuid4

from app.core import logs
from app.core.config import SERVICE_NAME, log_level, rabbitmq_log_settings

TRACE_HEADER = "X-Trace-Id"
_VALID_TRACE_ID = re.compile(r"[A-Za-z0-9._-]{1,64}")


class Trace(NamedTuple):
    """Sled trenutne zahteve; method in url sta None zunaj HTTP zahteve (npr. delavec)."""

    trace_id: str | None
    method: str | None = None
    url: str | None = None


# Sled trenutne zahteve; vsaka zahteva ima svojo vrednost.
_trace: ContextVar[Trace | None] = ContextVar("trace", default=None)
_NO_TRACE = Trace(None)
_default_factory = logging.getLogRecordFactory()


def start_trace(
    header_value: str | None, method: str | None = None, url: str | None = None
) -> Token[Trace | None]:
    """Uporabi prejeti trace id, če je veljaven, sicer ustvari novega."""
    if header_value and _VALID_TRACE_ID.fullmatch(header_value):
        trace_id = header_value
    else:
        trace_id = str(uuid4())
    return _trace.set(Trace(trace_id, method, url))


def end_trace(token: Token[Trace | None]) -> None:
    _trace.reset(token)


def current_trace_id() -> str:
    return (_trace.get() or _NO_TRACE).trace_id or "-"


def setup_logging() -> None:
    """Vsak zapis dobi trace_id, method in url trenutne zahteve; izpis in prenos po docs/03 §12."""

    def factory_with_trace(*args, **kwargs) -> logging.LogRecord:
        record = _default_factory(*args, **kwargs)
        record.trace_id, record.method, record.url = _trace.get() or _NO_TRACE
        return record

    logging.setLogRecordFactory(factory_with_trace)
    logs.configure(SERVICE_NAME, log_level(), rabbitmq_log_settings())
