"""Tabela heartbeat: prejeti heartbeati vseh komponent (docs/03 §13).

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
        "heartbeat",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("ime_storitve", sa.Text, nullable=False),
        sa.Column("status", sa.Text, nullable=False),
        sa.Column("odzivni_cas_ms", sa.Integer, nullable=False),
        sa.Column(
            "prejet_ob", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint("status IN ('UP', 'DOWN')", name="ck_heartbeat_status"),
        sa.CheckConstraint("odzivni_cas_ms >= 0", name="ck_heartbeat_odzivni_cas_ms"),
    )
    # zadnji heartbeat storitve in njena zgodovina, najnovejši najprej
    op.create_index(
        "ix_heartbeat_ime_storitve_prejet_ob",
        "heartbeat",
        ["ime_storitve", sa.text("prejet_ob DESC")],
    )


def downgrade() -> None:
    op.drop_table("heartbeat")
