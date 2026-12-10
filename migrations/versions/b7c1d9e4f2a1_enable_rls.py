"""enable RLS and revoke Data API access on Scentinel tables

Revision ID: b7c1d9e4f2a1
Revises: ed2a2cfb6f54
Create Date: 2026-12-10

The backend connects with the Postgres role and is unaffected by RLS. The Data
API (PostgREST) exposes the public schema to `anon` / `authenticated`; without
this migration those roles could read or write research data with the anon key.
No policies are created on purpose: deny everything, and grant explicitly later
if a table ever needs client access.

On SQLite this migration is a no-op so local development keeps working.
"""
from alembic import op
import sqlalchemy as sa

revision = "b7c1d9e4f2a1"
down_revision = "ed2a2cfb6f54"
branch_labels = None
depends_on = None

def _tables(bind) -> list[str]:
    """Whatever the initial migration actually created, minus Alembic's own
    bookkeeping. Deriving the list instead of hardcoding it prevents the drift
    that broke this migration once (`alarm_state` vs `alarm_states`)."""
    return [t for t in sa.inspect(bind).get_table_names() if t != "alembic_version"]


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    for table in _tables(bind):
        op.execute(sa.text(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY'))
        op.execute(sa.text(f'ALTER TABLE "{table}" FORCE ROW LEVEL SECURITY'))
    roles = {r for (r,) in bind.execute(
        sa.text("SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')"))}
    if roles:
        for table in _tables(bind):
            op.execute(sa.text(
                f'REVOKE ALL ON TABLE "{table}" FROM {", ".join(sorted(roles))}'))
    # sequences keep their grants; the backend is the only writer
    if roles:
        op.execute(sa.text(
            f'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {", ".join(sorted(roles))}'))


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    roles = {r for (r,) in bind.execute(
        sa.text("SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')"))}
    for table in _tables(bind):
        if roles:
            op.execute(sa.text(
                f'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "{table}" '
                f'TO {", ".join(sorted(roles))}'))
        op.execute(sa.text(f'ALTER TABLE "{table}" NO FORCE ROW LEVEL SECURITY'))
        op.execute(sa.text(f'ALTER TABLE "{table}" DISABLE ROW LEVEL SECURITY'))
