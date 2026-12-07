"""Alembic požene migracije na povezavi, ki jo odpre run_migrations() (lastnik sheme)."""

from alembic import context
from app.core.database import Base

connection = context.config.attributes["connection"]
context.configure(connection=connection, target_metadata=Base.metadata)
with context.begin_transaction():
    context.run_migrations()
