"""Telesa zahtev in odgovorov monitorja (docs/03 §13.2). Imena polj so slovenska po nalogi."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.domain.status import service_state
from app.repository.models import Heartbeat

SERVICE_NAME = r"^[a-z0-9][a-z0-9-]{0,62}$"
State = Literal["UP", "DOWN"]


def utc(moment: datetime | None) -> datetime | None:
    """Čas v UTC, da ga JSON izpiše z `Z` (npr. 2026-12-21T10:00:00Z)."""
    return moment.astimezone(UTC) if moment else None


class HeartbeatIn(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {"imeStoritve": "sales-service", "status": "UP", "odzivniCasMs": 42}
        },
    )

    imeStoritve: Annotated[str, Field(pattern=SERVICE_NAME)]
    status: State
    odzivniCasMs: Annotated[int, Field(ge=0, le=600000, strict=True)]


class HeartbeatOut(BaseModel):
    id: int
    imeStoritve: str
    status: State
    odzivniCasMs: int
    prejetOb: datetime

    @classmethod
    def of(cls, heartbeat: Heartbeat) -> "HeartbeatOut":
        return cls(
            id=heartbeat.id,
            imeStoritve=heartbeat.ime_storitve,
            status=heartbeat.status,
            odzivniCasMs=heartbeat.odzivni_cas_ms,
            prejetOb=utc(heartbeat.prejet_ob),
        )


class HeartbeatPage(BaseModel):
    items: list[HeartbeatOut]
    total: int
    limit: int
    offset: int


class StatusEntry(BaseModel):
    imeStoritve: str
    status: State
    zadnjiHeartbeat: datetime | None
    odzivniCasMs: int | None

    @classmethod
    def of(cls, name: str, latest: Heartbeat | None, now: datetime, threshold: int):
        status, _ = service_state(latest, now, threshold)
        return cls(
            imeStoritve=name,
            status=status,
            zadnjiHeartbeat=utc(latest.prejet_ob) if latest else None,
            odzivniCasMs=latest.odzivni_cas_ms if latest else None,
        )


class StatusList(BaseModel):
    cas: datetime
    pragSekund: int
    storitve: list[StatusEntry]


class StatusDetail(StatusEntry):
    zadnjiJavljeniStatus: State | None
    starostSekund: int | None
    pragSekund: int

    @classmethod
    def of(cls, name: str, latest: Heartbeat | None, now: datetime, threshold: int):
        status, age = service_state(latest, now, threshold)
        return cls(
            imeStoritve=name,
            status=status,
            zadnjiHeartbeat=utc(latest.prejet_ob) if latest else None,
            odzivniCasMs=latest.odzivni_cas_ms if latest else None,
            zadnjiJavljeniStatus=latest.status if latest else None,
            starostSekund=age,
            pragSekund=threshold,
        )
