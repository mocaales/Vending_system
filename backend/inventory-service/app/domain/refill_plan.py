"""Plan polnjenja (docs/03 §7): predali, ki jih mora operater napolniti ali izprazniti."""

from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.expiry import is_expired, local_today
from app.repository.models import Slot


class RefillReason(StrEnum):
    EMPTY = "EMPTY"  # predal brez izdelka
    LOW_STOCK = "LOW_STOCK"  # količina do praga (enako kot alarm LOW_STOCK)
    EXPIRING_SOON = "EXPIRING_SOON"  # rok poteče v expiryWithinDays dneh
    EXPIRED = "EXPIRED"  # zaloga je potekla (B4)


def refill_plan(
    session: Session, machine_id: UUID | None, within_days: int, now: datetime | None = None
) -> list[tuple[Slot, list[RefillReason]]]:
    """Predali z vsaj enim razlogom, razvrščeni po avtomatu in predalu."""
    query = select(Slot).order_by(Slot.machine_id, Slot.slot)
    if machine_id is not None:
        query = query.where(Slot.machine_id == machine_id)
    plan = []
    for stock in session.scalars(query):
        reasons = slot_reasons(stock, within_days, now)
        if reasons:
            plan.append((stock, reasons))
    return plan


def slot_reasons(stock: Slot, within_days: int, now: datetime | None = None) -> list[RefillReason]:
    if stock.product_id is None:
        return [RefillReason.EMPTY]
    reasons = []
    if stock.quantity <= stock.low_stock_threshold:
        reasons.append(RefillReason.LOW_STOCK)
    if is_expired(stock.expiry_date, now):
        reasons.append(RefillReason.EXPIRED)
    elif stock.expiry_date <= local_today(now) + timedelta(days=within_days):
        reasons.append(RefillReason.EXPIRING_SOON)
    return reasons
