"""Štirje klici monitorja (docs/03 §13.1). Poti nimajo predpone /v1, ker jih določa naloga."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.api.schemas import (
    SERVICE_NAME,
    HeartbeatIn,
    HeartbeatOut,
    HeartbeatPage,
    StatusDetail,
    StatusEntry,
    StatusList,
)
from app.core.clock import utc_now
from app.core.config import down_after_seconds, expected_services
from app.core.database import get_session
from app.core.errors import ApiError, error_docs
from app.core.security import require_heartbeat_key
from app.domain import heartbeats
from app.domain.heartbeats import Retention

router = APIRouter(
    responses=error_docs({503: "`DEPENDENCY_UNAVAILABLE`: the database does not answer."})
)
SessionDep = Annotated[Session, Depends(get_session)]
NowDep = Annotated[datetime, Depends(utc_now)]
ServiceName = Annotated[str, Path(pattern=SERVICE_NAME, examples=["sales-service"])]
INVALID = {422: "`VALIDATION_ERROR`: invalid body, path or query."}
NOT_FOUND = error_docs(
    INVALID | {404: "`SERVICE_NOT_FOUND`: name is neither expected nor recorded."}
)
retention = Retention()


@router.post(
    "/heartbeats",
    status_code=201,
    tags=["Heartbeats"],
    summary="Record a heartbeat",
    description="Called by the components of the group. The monitor sets `prejetOb`.",
    dependencies=[Depends(require_heartbeat_key)],
    responses=error_docs(INVALID | {401: "`UNAUTHENTICATED`: missing or wrong `X-Heartbeat-Key`."}),
)
def record_heartbeat(body: HeartbeatIn, session: SessionDep, now: NowDep) -> HeartbeatOut:
    heartbeat = heartbeats.record(session, body.imeStoritve, body.status, body.odzivniCasMs, now)
    result = HeartbeatOut.of(heartbeat)
    retention.run_if_due(session, now)
    return result


@router.get(
    "/status",
    tags=["Status"],
    summary="Current status of all services",
    description="All expected services and every other service that reported, sorted by name.",
)
def list_status(session: SessionDep, now: NowDep) -> StatusList:
    latest = heartbeats.latest_per_service(session)
    names = sorted(set(expected_services()) | set(latest))
    threshold = down_after_seconds()
    return StatusList(
        cas=now,
        pragSekund=threshold,
        storitve=[StatusEntry.of(name, latest.get(name), now, threshold) for name in names],
    )


@router.get(
    "/status/{imeStoritve}",
    tags=["Status"],
    summary="Details and time of the last heartbeat of one service",
    responses=NOT_FOUND,
)
def get_status(imeStoritve: ServiceName, session: SessionDep, now: NowDep) -> StatusDetail:
    latest = heartbeats.latest(session, imeStoritve)
    require_known(imeStoritve, latest is not None)
    return StatusDetail.of(imeStoritve, latest, now, down_after_seconds())


@router.get(
    "/heartbeats/{imeStoritve}",
    tags=["Heartbeats"],
    summary="History of heartbeats of one service, newest first",
    responses=NOT_FOUND,
)
def list_heartbeats(
    imeStoritve: ServiceName,
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=1000)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> HeartbeatPage:
    items, total = heartbeats.history(session, imeStoritve, limit, offset)
    require_known(imeStoritve, total > 0)
    return HeartbeatPage(
        items=[HeartbeatOut.of(item) for item in items], total=total, limit=limit, offset=offset
    )


def require_known(name: str, has_heartbeats: bool) -> None:
    """404 samo za ime, ki ni pričakovano in nima heartbeatov (docs/03 §13.3)."""
    if not has_heartbeats and name not in expected_services():
        raise ApiError(404, "SERVICE_NOT_FOUND", "Service is not known.")
