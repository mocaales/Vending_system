"""Poti /logs: uvoz iz RabbitMQ, iskanje po obdobju in brisanje.

Poti nimajo predpone /v1, ker jih tako predpisuje naloga (docs/03 §12.5).
"""

import re
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from fastapi.exceptions import RequestValidationError
from sqlalchemy.orm import Session

from app.api.schemas import ImportOut, LogOut, LogPage
from app.core.database import get_session
from app.core.errors import COMMON_ERRORS, error_docs
from app.core.security import require_service_token
from app.domain import logs

router = APIRouter(
    tags=["logs"],
    dependencies=[Depends(require_service_token)],
    responses=error_docs(COMMON_ERRORS),
)
SessionDep = Annotated[Session, Depends(get_session)]
ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def period(datumOd: str, datumDo: str) -> tuple[date, date]:
    """Parametra poti: datuma YYYY-MM-DD (UTC), od <= do; sicer 422 VALIDATION_ERROR."""
    start = _parse_date("datumOd", datumOd)
    end = _parse_date("datumDo", datumDo)
    if start > end:
        raise _validation_error("datumDo", "must not be before datumOd")
    return start, end


def _parse_date(name: str, value: str) -> date:
    try:
        if not ISO_DATE.fullmatch(value):
            raise ValueError
        return date.fromisoformat(value)
    except ValueError:
        raise _validation_error(name, "must be a date YYYY-MM-DD") from None


def _validation_error(field: str, issue: str) -> RequestValidationError:
    return RequestValidationError([{"type": "value_error", "loc": ("path", field), "msg": issue}])


@router.post(
    "/logs",
    summary="Import all logs from RabbitMQ into the database",
    responses=error_docs(
        {
            503: "`BROKER_UNAVAILABLE`: RabbitMQ is not reachable. "
            "`DEPENDENCY_UNAVAILABLE`: the database does not answer; messages stay in the queue."
        }
    ),
)
def import_logs(session: SessionDep) -> ImportOut:
    return ImportOut(**logs.import_logs(session))


@router.get(
    "/logs/{datumOd}/{datumDo}",
    summary="Logs in a period (UTC days, both included)",
    responses=error_docs(
        {
            400: "`BAD_REQUEST`: `limit` or `offset` is not a number.",
            422: "`VALIDATION_ERROR`: invalid date, `datumOd` after `datumDo` or bad `limit`.",
        }
    ),
)
def find_logs(
    session: SessionDep,
    days: Annotated[tuple[date, date], Depends(period)],
    correlationId: str | None = None,
    service: str | None = None,
    level: str | None = None,
    limit: Annotated[int, Query(ge=1, le=5000)] = 1000,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> LogPage:
    filters = {"correlation_id": correlationId, "service": service, "level": level}
    filters = {column: value for column, value in filters.items() if value is not None}
    items, total = logs.find_logs(session, *days, filters, limit, offset)
    return LogPage(
        items=[LogOut.of(item) for item in items], total=total, limit=limit, offset=offset
    )


@router.delete(
    "/logs",
    status_code=204,
    summary="Delete all stored logs",
)
def delete_logs(session: SessionDep) -> Response:
    logs.delete_logs(session)
    return Response(status_code=204)
