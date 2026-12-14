"""Zagon prave aplikacije na prazni bazi: migracije, tabela log_entry, zdravje, OpenAPI."""

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text


def test_ready_with_database(client):
    response = client.get("/health/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "UP"}


def test_migrations_ran_on_startup(client, owner_engine):
    latest = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()

    with owner_engine.connect() as connection:
        version = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()

    assert version == latest


def test_message_id_is_unique(client, owner_engine):
    with owner_engine.connect() as connection:
        columns = connection.execute(
            text(
                "SELECT k.column_name FROM information_schema.table_constraints c"
                " JOIN information_schema.key_column_usage k"
                " ON k.constraint_name = c.constraint_name"
                " WHERE c.table_name = 'log_entry' AND c.constraint_type = 'UNIQUE'"
            )
        ).scalars()

        assert list(columns) == ["message_id"]


def test_openapi_has_log_paths_without_health(client):
    paths = client.get("/openapi.json").json()["paths"]

    assert set(paths) == {"/logs", "/logs/{datumOd}/{datumDo}"}
