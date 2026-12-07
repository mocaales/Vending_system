"""Izvajalna vloga baze (#162): storitev sme samo brati in pisati vrstice, sheme ne spreminja."""

import pytest
from app.core.database import get_engine, run_migrations
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from tests.integration.helpers import put_slot, slot_body

FORBIDDEN = [
    "DROP TABLE movements",
    "ALTER TABLE movements ADD COLUMN x int",
    "TRUNCATE movements",
    "CREATE TABLE x (id int)",
]


def test_service_runs_as_app_role(client):
    with get_engine().connect() as connection:
        assert connection.execute(text("SELECT current_user")).scalar() == "inventory_app"


@pytest.mark.parametrize("sql", FORBIDDEN)
def test_app_role_cannot_change_schema(client, sql):
    with get_engine().connect() as connection:
        with pytest.raises(ProgrammingError, match="permission denied|must be owner"):
            connection.execute(text(sql))


def test_app_role_writes_rows(client, machine_id, product_id):
    response = put_slot(client, machine_id, "A1", slot_body(product_id))

    assert response.status_code == 200


def test_migrations_run_again_on_existing_database(client, machine_id, product_id):
    """Ponovni zagon na obstoječem volumnu: migracije in vloga se le posodobijo."""
    run_migrations()

    response = put_slot(client, machine_id, "A1", slot_body(product_id))

    assert response.status_code == 200
