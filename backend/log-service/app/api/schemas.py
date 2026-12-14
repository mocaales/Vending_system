"""Odgovori log-service (docs/03 §12.5)."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.repository.models import LogEntry


class ImportOut(BaseModel):
    imported: int
    duplicates: int
    remaining: int


class LogOut(BaseModel):
    id: int
    messageId: UUID
    timestamp: datetime
    level: str
    service: str
    logger: str | None
    method: str | None
    url: str | None
    correlationId: str | None
    message: str
    line: str | None
    importedAt: datetime

    @classmethod
    def of(cls, entry: LogEntry) -> "LogOut":
        return cls(
            id=entry.id,
            messageId=entry.message_id,
            timestamp=entry.ts,
            level=entry.level,
            service=entry.service,
            logger=entry.logger,
            method=entry.method,
            url=entry.url,
            correlationId=entry.correlation_id,
            message=entry.message,
            line=entry.line,
            importedAt=entry.imported_at,
        )


class LogPage(BaseModel):
    items: list[LogOut]
    total: int
    limit: int
    offset: int
