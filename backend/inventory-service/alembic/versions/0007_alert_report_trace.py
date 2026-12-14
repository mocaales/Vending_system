"""Outbox poročil za Monitoring si zapomni trace id spremembe (#196).

Delavec pošlje poročilo z istim X-Trace-Id, kot ga je imela zahteva, ki je poročilo spremenila, zato
je prodaja sledljiva do Monitoringa.

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("alert_reports", sa.Column("trace_id", sa.String(64), nullable=True))


def downgrade() -> None:
    op.drop_column("alert_reports", "trace_id")
