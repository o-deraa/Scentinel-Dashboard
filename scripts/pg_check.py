"""PostgreSQL readiness check. Refuses to pretend.

  python scripts/pg_check.py              # uses DATABASE_URL
  python scripts/pg_check.py --url postgresql://...

Runs `alembic upgrade head` then inserts and rolls back a device + sample.
Requires a real PostgreSQL instance; nothing here fakes a connection.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=None)
    args = ap.parse_args()

    import os
    if args.url:
        os.environ["DATABASE_URL"] = args.url
    url = os.environ.get("DATABASE_URL", "")
    if not url.startswith("postgresql"):
        print("SKIP: DATABASE_URL is not a PostgreSQL URL. PostgreSQL verification "
              "stays PENDING until one is provided. Nothing was tested.")
        return 2

    print("running alembic upgrade head against PostgreSQL...")
    result = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"],
                            cwd=ROOT, capture_output=True, text=True)
    print(result.stdout.strip() or result.stderr.strip())
    if result.returncode != 0:
        print("FAILED: migration did not apply")
        return 1

    from sqlalchemy import text
    from app.db import engine, init_db
    init_db()
    with engine.connect() as conn:
        conn.execute(text("BEGIN"))
        conn.execute(text(
            "INSERT INTO devices (device_id, first_seen, last_seen, last_source, hardware_profile) "
            "VALUES ('pg-check', now(), now(), 'synthetic', 'enose-v1-ref')"))
        conn.execute(text(
            "INSERT INTO samples (device_id, boot_id, seq, uptime_ms, received_at, source, "
            "protocol_version, hardware_profile, payload, kind, buffered) "
            "VALUES ('pg-check', 'pg-boot', 1, 1000, now(), 'synthetic', 2, 'enose-v1-ref', "
            ":payload, 'monitoring', false)"), {"payload": json.dumps({"probe": True})})
        rows = conn.execute(text("SELECT count(*) FROM samples WHERE device_id = 'pg-check'")).scalar()
        conn.execute(text("ROLLBACK"))

    print(f"PASS: schema applied, insert visible in transaction ({rows} row), rolled back")
    print(f"checked at {datetime.now(timezone.utc).isoformat()}")
    print("\nStill to verify by hand: pooler vs direct host for migrations, "
          "Supabase bucket upload/download, JWT from the real project.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
