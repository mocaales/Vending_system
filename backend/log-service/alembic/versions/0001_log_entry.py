"""Tabela log_entry: dnevniški zapisi, prevzeti iz RabbitMQ (docs/03 §12).

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "log_entry",
        sa.Column("id", sa.BigInteger, primary_key=True),  # bigserial
        sa.Column("message_id", sa.Uuid, nullable=False),
        sa.Column("ts", sa.DateTime(timezone=True), nullable=False),
        sa.Column("level", sa.Text, nullable=False),
        sa.Column("service", sa.Text, nullable=False),
        sa.Column("logger", sa.Text),
        sa.Column("method", sa.Text),
        sa.Column("url", sa.Text),
        sa.Column("correlation_id", sa.Text),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("line", sa.Text),
        sa.Column(
            "imported_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        # ponovna dostava istega sporočila ne ustvari dvojnika
        sa.UniqueConstraint("message_id", name="uq_log_entry_message_id"),
    )
    op.create_index("ix_log_entry_ts", "log_entry", ["ts"])
    op.create_index("ix_log_entry_correlation_id", "log_entry", ["correlation_id"])


def downgrade() -> None:
    op.drop_table("log_entry")
