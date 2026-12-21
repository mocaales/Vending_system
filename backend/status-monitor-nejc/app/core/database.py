"""Povezava do baze (SQLAlchemy 2 + psycopg 3) in migracije (Alembic)."""

from collections.abc import Iterator
from functools import cache
from typing import Annotated

from alembic import command
from alembic.config import Config
from fastapi import Depends
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from app.core.config import database_url


class Base(DeclarativeBase):
    """Osnovni razred za tabele monitorja."""


@cache
def get_engine() -> Engine:
    """En bazen povezav na proces. Neon bazo ob mirovanju uspava, zato pool_pre_ping."""
    return create_engine(
        database_url(),
        pool_size=5,
        max_overflow=5,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 10},
    )


def get_session(engine: Annotated[Engine, Depends(get_engine)]) -> Iterator[Session]:
    """Odvisnost poti: ena seja na zahtevo, ki se po zahtevi zapre."""
    with Session(engine) as session:
        yield session


def run_migrations() -> None:
    """Ob zagonu posodobi tabele (alembic upgrade head)."""
    with get_engine().begin() as connection:
        config = Config("alembic.ini")
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
