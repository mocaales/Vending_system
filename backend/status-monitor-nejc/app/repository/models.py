"""Tabela heartbeat (ustvari jo migracija 0001)."""

from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Identity, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Heartbeat(Base):
    __tablename__ = "heartbeat"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    ime_storitve: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text)
    odzivni_cas_ms: Mapped[int] = mapped_column(Integer)
    prejet_ob: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
