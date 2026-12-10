"""tighten Data API defaults

Revision ID: c9d2e5f7a3b2
Revises: b7c1d9e4f2a1
Create Date: 2026-12-10

The previous revision revoked table grants that already existed, but Supabase's
default privileges still hand future tables to `anon` / `authenticated`, and
Alembic's own `alembic_version` kept TRUNCATE/REFERENCES/TRIGGER grants. Revoking
the defaults closes the hole for every table created later; the explicit revoke
cleans the version table.
"""
from alembic import op
import sqlalchemy as sa

revision = "c9d2e5f7a3b2"
down_revision = "b7c1d9e4f2a1"
branch_labels = None
depends_on = None


def _roles(bind) -> list[str]:
    return [r for (r,) in bind.execute(sa.text(
        "SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') ORDER BY 1"))]


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    roles = _roles(bind)
    if not roles:
        return
    joined = ", ".join(roles)
    op.execute(sa.text(f"REVOKE ALL ON TABLE alembic_version FROM {joined}"))
    op.execute(sa.text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM {joined}"))
    op.execute(sa.text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM {joined}"))
    op.execute(sa.text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM {joined}"))


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    roles = _roles(bind)
    if not roles:
        return
    joined = ", ".join(roles)
    op.execute(sa.text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO {joined}"))
    op.execute(sa.text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO {joined}"))
