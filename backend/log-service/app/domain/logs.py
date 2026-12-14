"""Uvoz zapisov iz RabbitMQ, iskanje po obdobju in brisanje (docs/03 §12.5)."""

import json
import logging
from datetime import UTC, date, datetime, time, timedelta
from uuid import NAMESPACE_OID, UUID, uuid5

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.clients.rabbitmq import open_log_queue
from app.core.errors import ApiError
from app.repository.models import LogEntry

logger = logging.getLogger("app.logs")

MAX_PER_IMPORT = 10_000  # največ sporočil na en klic POST /logs
ROWS_PER_INSERT = 1_000  # PostgreSQL dovoli omejeno število parametrov v enem stavku
MAX_MESSAGE = 4_000


# --- sporočilo -> vrstica ----------------------------------------------------------------


def to_entry(body: bytes, message_id: str | None) -> dict:
    """Stolpci tabele log_entry za eno sporočilo; neveljavno sporočilo postane UNKNOWN."""
    return {"message_id": _message_id(body, message_id)} | _fields(body)


def _message_id(body: bytes, message_id: str | None) -> UUID:
    """message_id iz AMQP lastnosti; brez njega isti UUID za isto telo (uuid5)."""
    try:
        return UUID(message_id)
    except (TypeError, ValueError):
        return uuid5(NAMESPACE_OID, body.hex())


def _fields(body: bytes) -> dict:
    try:
        data = json.loads(body)
        return {
            "ts": _timestamp(data["timestamp"]),
            "level": _text(data["level"]),
            "service": _text(data["service"]),
            "logger": _optional_text(data.get("logger")),
            "method": _optional_text(data.get("method")),
            "url": _optional_text(data.get("url")),
            "correlation_id": _optional_text(data.get("correlationId")),
            "message": _text(data["message"])[:MAX_MESSAGE],
            "line": _optional_text(data.get("line")),
        }
    except (ValueError, TypeError, KeyError, AttributeError):  # ni JSON ali manjka polje
        return {
            "ts": datetime.now(UTC),
            "level": "UNKNOWN",
            "service": "unknown",
            "logger": None,
            "method": None,
            "url": None,
            "correlation_id": None,
            "message": _clean(body.decode("utf-8", errors="replace"))[:MAX_MESSAGE],
            "line": None,
        }


def _timestamp(value) -> datetime:
    """ISO-8601, npr. 2026-12-15T16:26:04.797Z; čas brez pasu velja kot UTC."""
    moment = datetime.fromisoformat(_text(value))
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def _text(value) -> str:
    if not isinstance(value, str):
        raise TypeError("expected text")
    return _clean(value)


def _optional_text(value) -> str | None:
    return None if value is None else _text(value)


def _clean(value: str) -> str:
    """PostgreSQL ne sprejme znaka NUL v besedilu; brez tega bi eno sporočilo ustavilo vrsto."""
    return value.replace("\x00", "")


# --- klici -------------------------------------------------------------------------------


def import_logs(session: Session) -> dict:
    """Prenese sporočila iz vrste v bazo; potrdi jih šele po commitu."""
    with open_log_queue() as queue:
        messages = queue.take(MAX_PER_IMPORT)
        imported = 0
        if messages:
            entries = [to_entry(message.body, message.message_id) for message in messages]
            last_tag = messages[-1].tag
            try:
                imported = _insert_new(session, entries)
                session.commit()
            except SQLAlchemyError:
                session.rollback()
                queue.requeue_until(last_tag)
                logger.exception("Uvoz ni uspel, %d sporočil vrnjenih v vrsto", len(messages))
                raise ApiError(503, "DEPENDENCY_UNAVAILABLE", "Database does not answer.") from None
            queue.ack_until(last_tag)
        result = {
            "imported": imported,
            "duplicates": len(messages) - imported,
            "remaining": queue.remaining(),
        }
    logger.info(
        "Uvoz: uvozeno=%(imported)d, podvojeno=%(duplicates)d, ostalo=%(remaining)d", result
    )
    return result


def _insert_new(session: Session, entries: list[dict]) -> int:
    """Vstavi zapise; obstoječ message_id preskoči. Vrne število novih vrstic."""
    inserted = 0
    for start in range(0, len(entries), ROWS_PER_INSERT):
        statement = (
            insert(LogEntry)
            .values(entries[start : start + ROWS_PER_INSERT])
            .on_conflict_do_nothing(index_elements=["message_id"])
            .returning(LogEntry.id)
        )
        inserted += len(session.execute(statement).all())
    return inserted


def find_logs(
    session: Session, start: date, end: date, filters: dict, limit: int, offset: int
) -> tuple[list[LogEntry], int]:
    """Zapisi od začetka dneva `start` do konca dneva `end` (UTC), razvrščeni po času in id.

    `filters` vsebuje samo podane filtre, npr. {"correlation_id": "abc", "service": "gateway"}.
    """
    conditions = [
        LogEntry.ts >= datetime.combine(start, time.min, UTC),
        LogEntry.ts < datetime.combine(end + timedelta(days=1), time.min, UTC),
    ]
    conditions += [getattr(LogEntry, column) == value for column, value in filters.items()]

    total = session.scalar(select(func.count()).select_from(LogEntry).where(*conditions))
    query = select(LogEntry).where(*conditions).order_by(LogEntry.ts, LogEntry.id)
    items = session.scalars(query.limit(limit).offset(offset)).all()
    logger.info("Iskanje %s..%s %s: najdenih=%d", start, end, filters, total)
    return list(items), total


def delete_logs(session: Session) -> None:
    deleted = session.execute(delete(LogEntry)).rowcount
    session.commit()
    logger.info("Izbrisanih zapisov: %d", deleted)
