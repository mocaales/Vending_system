"""Poveže dele predloge `core` z aplikacijo FastAPI."""

import logging
import time
from urllib.parse import quote

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException

from app.core import health
from app.core.errors import (
    ApiError,
    error_response,
    handle_api_error,
    handle_http_error,
    handle_validation_error,
)
from app.core.trace import TRACE_HEADER, current_trace_id, end_trace, start_trace

logger = logging.getLogger("app.request")


def setup_core(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, handle_api_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(HTTPException, handle_http_error)
    app.middleware("http")(trace_requests)
    app.include_router(health.router)


async def trace_requests(request: Request, call_next):
    """Za vsako zahtevo: nastavi trace id, ujame nepričakovane napake (500) in zapiše dnevnik."""
    # brez poizvedbenega niza (docs/03 §12.1); zakodiran, da presledek ne razbije vrstice
    url = quote(str(request.url.replace(query="")), safe=":/")
    token = start_trace(request.headers.get(TRACE_HEADER), request.method, url)
    start = time.perf_counter()
    try:
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("Unexpected error")
            response = error_response(500, "INTERNAL_ERROR", "Unexpected server error.")

        response.headers[TRACE_HEADER] = current_trace_id()
        duration = round((time.perf_counter() - start) * 1000)
        logger.log(
            access_level(request.url.path, response.status_code),
            "%s %s -> %s (%d ms)",
            request.method,
            request.url.path,
            response.status_code,
            duration,
        )
        return response
    finally:
        end_trace(token)


def access_level(path: str, status: int) -> int:
    """5xx ERROR, 4xx WARN (razen 404), sicer INFO; zdravje in specifikacija samo DEBUG, da
    Docker healthcheck ne zasuje dnevnika."""
    if path.startswith(("/health/", "/openapi.json")):
        return logging.DEBUG
    if status >= 500:
        return logging.ERROR
    if status >= 400 and status != 404:
        return logging.WARNING
    return logging.INFO
