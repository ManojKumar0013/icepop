"""Add order-scoped guest receipts and durable gift-card purchase records."""
import sqlalchemy as sa
from alembic import op

from alembic_helpers import add_column_if_missing
from core.models import GiftCardPurchase

revision = "0004_checkout_integrity"
down_revision = "0003_delivery_otp_channels"
branch_labels = None
depends_on = None


def upgrade():
    add_column_if_missing("orders", sa.Column("guest_token_hash", sa.String(64), nullable=True))
    GiftCardPurchase.__table__.create(op.get_bind(), checkfirst=True)


def downgrade():
    pass
