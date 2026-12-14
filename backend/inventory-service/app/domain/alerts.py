"""Poročila za Monitoring: LOW_STOCK in EXPIRING_SOON (outbox, docs/03 §5 in §7, docs/01 §3).

Za vsak avtomat in tip je v outboxu ena vrstica z zadnjim poročilom. Sprememba zaloge jo posodobi v
isti transakciji, delavec pa jo pošlje kasneje. Monitoring zavrne starejšo ali enako verzijo
(ločeno za vsak tip), zato je dovolj poslati samo zadnje poročilo; vmesna se lahko preskočijo.
"""

import logging
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.clients.monitoring import MonitoringClient
from app.core.config import expiry_warning_days
from app.core.trace import current_trace_id, end_trace, start_trace
from app.domain.expiry import local_today
from app.repository.models import AlertReport, Slot

logger = logging.getLogger("app.alerts")


def low_slots(session: Session, machine_id: UUID) -> list[dict]:
    """LOW_STOCK: predali z izdelkom in količino do praga; predal brez izdelka v poročilu ni."""
    slots = session.scalars(
        select(Slot)
        .where(
            Slot.machine_id == machine_id,
            Slot.product_id.is_not(None),
            Slot.quantity <= Slot.low_stock_threshold,
        )
        .order_by(Slot.slot)
    ).all()
    return [
        {
            "slotCode": stock.slot,
            "productId": str(stock.product_id),
            "quantity": stock.quantity,
            "lowStockThreshold": stock.low_stock_threshold,
        }
        for stock in slots
    ]


def expiring_slots(session: Session, machine_id: UUID, now: datetime | None = None) -> list[dict]:
    """EXPIRING_SOON: predali z izdelkom, ki jim rok poteče v EXPIRY_WARNING_DAYS dneh (lokalni
    datum v Ljubljani); potekla zaloga je v poročilu, dokler predal ni izpraznjen."""
    last_day = local_today(now) + timedelta(days=expiry_warning_days())
    slots = session.scalars(
        select(Slot)
        .where(
            Slot.machine_id == machine_id,
            Slot.product_id.is_not(None),
            Slot.expiry_date <= last_day,
        )
        .order_by(Slot.slot)
    ).all()
    return [
        {
            "slotCode": stock.slot,
            "productId": str(stock.product_id),
            "batchCode": stock.batch_code,
            "expiryDate": stock.expiry_date.isoformat(),
            "quantity": stock.quantity,
        }
        for stock in slots
    ]


def record_alerts(session: Session, machine_id: UUID) -> None:
    """Po spremembi zaloge (pred commit) preračuna obe poročili avtomata."""
    record_report(session, machine_id, "LOW_STOCK")
    record_report(session, machine_id, "EXPIRING_SOON")


def refresh_expiring(session: Session, now: datetime | None = None) -> None:
    """Dnevni preračun EXPIRING_SOON: nov dan premakne predal v okno brez spremembe zaloge."""
    machine_ids = session.scalars(select(Slot.machine_id).distinct()).all()
    for machine_id in machine_ids:
        record_report(session, machine_id, "EXPIRING_SOON", now)
        session.commit()  # vsak avtomat posebej, da zaklep vrstice ne traja dolgo


def record_report(
    session: Session, machine_id: UUID, alert_type: str, now: datetime | None = None
) -> None:
    """Če se je seznam predalov za tip spremenil, zapiše novo poročilo z večjo verzijo.
    Prazen seznam pomeni, da alarma ni več (Monitoring ga razreši)."""
    # Vrstica (avtomat, tip) je zaklenjena do commit, zato sočasne spremembe dobijo zaporedne
    # verzije.
    session.execute(
        insert(AlertReport)
        .values(machine_id=machine_id, type=alert_type, version=0, slots=[], sent_version=0)
        .on_conflict_do_nothing()
    )
    report = session.get(
        AlertReport, (machine_id, alert_type), with_for_update=True, populate_existing=True
    )

    # Šele po zaklepu: seznam vidi vse prejšnje spremembe.
    if alert_type == "LOW_STOCK":
        slots = low_slots(session, machine_id)
    else:
        slots = expiring_slots(session, machine_id, now)
    if slots != report.slots:
        report.version += 1
        report.slots = slots
        report.trace_id = current_trace_id()  # delavec pošlje poročilo z isto sledjo
        logger.info(
            "%s report version %d recorded machineId=%s slots=%d",
            alert_type,
            report.version,
            machine_id,
            len(slots),
        )


def send_pending(session: Session, monitoring: MonitoringClient) -> None:
    """Pošlje poročila, ki še niso poslana. Neuspešno ostane v outboxu za naslednji poskus.
    Vsako se pošlje s sledjo zahteve, ki ga je spremenila (X-Trace-Id)."""
    pending = session.scalars(
        select(AlertReport)
        .where(AlertReport.sent_version < AlertReport.version)
        .order_by(AlertReport.machine_id, AlertReport.type)
    ).all()
    reports = [
        (
            report.trace_id,
            {
                "machineId": str(report.machine_id),
                "type": report.type,
                "version": report.version,
                "slots": report.slots,
            },
        )
        for report in pending
    ]
    session.commit()  # med klici Monitoringa ni odprte transakcije

    for trace_id, report in reports:
        token = start_trace(trace_id)
        try:
            _send(session, monitoring, report)
        finally:
            end_trace(token)


def _send(session: Session, monitoring: MonitoringClient, report: dict) -> None:
    if not monitoring.send_report(report):
        logger.warning(
            "%s report version %d not accepted machineId=%s, will retry",
            report["type"],
            report["version"],
            report["machineId"],
        )
        return
    session.execute(
        update(AlertReport)
        .where(
            AlertReport.machine_id == UUID(report["machineId"]),
            AlertReport.type == report["type"],
            AlertReport.sent_version < report["version"],
        )
        .values(sent_version=report["version"])
    )
    session.commit()
    logger.info(
        "%s report version %d sent machineId=%s",
        report["type"],
        report["version"],
        report["machineId"],
    )
