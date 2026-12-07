"""Povezava do baze (SQLAlchemy 2 + psycopg 3) in migracije (Alembic)."""

from collections.abc import Iterator
from functools import cache
from pathlib import Path
from typing import Annotated

from alembic import command
from alembic.config import Config
from fastapi import Depends
from sqlalchemy import Connection, Engine, create_engine, make_url, text
from sqlalchemy.orm import DeclarativeBase, Session

from app.core.config import database_url, migration_database_url


class Base(DeclarativeBase):
    """Osnovni razred za tabele storitve."""


@cache
def get_engine() -> Engine:
    """En bazen povezav na proces (izvajalna vloga): 5 stalnih in največ 5 dodatnih povezav."""
    return create_engine(
        database_url(),
        pool_size=5,
        max_overflow=5,
        connect_args={"connect_timeout": 3},
    )


def get_session(engine: Annotated[Engine, Depends(get_engine)]) -> Iterator[Session]:
    """Odvisnost poti: ena seja na zahtevo, ki se po zahtevi zapre."""
    with Session(engine) as session:
        yield session


def run_migrations() -> None:
    """Ob zagonu: kot lastnik sheme posodobi tabele (alembic upgrade head) in izvajalno vlogo."""
    engine = create_engine(migration_database_url())
    try:
        with engine.begin() as connection:
            config = Config("alembic.ini")
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            grant_app_role(connection)
    finally:
        engine.dispose()


def grant_app_role(connection: Connection) -> None:
    """Ustvari ali posodobi vlogo iz DATABASE_URL: samo vrstice, brez DDL in TRUNCATE (#162)."""
    app = make_url(database_url())
    connection.execute(
        text(
            "SELECT set_config('app_role.name', :name, true),"
            " set_config('app_role.password', :pw, true)"
        ),
        {"name": app.username, "pw": app.password},  # geslo kot parameter, ne v besedilu SQL
    )
    connection.execute(text(Path("alembic/runtime_role.sql").read_text(encoding="utf-8")))
