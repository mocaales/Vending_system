"""Outbox poročil za Monitoring dobi tip: LOW_STOCK in EXPIRING_SOON (#157).

Tabela low_stock_reports postane alert_reports; obstoječe vrstice so LOW_STOCK. Vsak tip ima
svojo verzijo, zato je ključ (machine_id, type).

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.rename_table("low_stock_reports", "alert_reports")
    op.add_column(
        "alert_reports",
        sa.Column("type", sa.String(20), nullable=False, server_default="LOW_STOCK"),
    )
    op.alter_column("alert_reports", "type", server_default=None)
    op.drop_constraint("low_stock_reports_pkey", "alert_reports", type_="primary")
    op.create_primary_key("alert_reports_pkey", "alert_reports", ["machine_id", "type"])


def downgrade() -> None:
    op.execute("DELETE FROM alert_reports WHERE type <> 'LOW_STOCK'")
    op.drop_constraint("alert_reports_pkey", "alert_reports", type_="primary")
    op.create_primary_key("low_stock_reports_pkey", "alert_reports", ["machine_id"])
    op.drop_column("alert_reports", "type")
    op.rename_table("alert_reports", "low_stock_reports")
