"""Retention CLI.

  python scripts/retention.py --report
  python scripts/retention.py --dry-run
  python scripts/retention.py --apply --days 7 --bucket 60

Research samples (kind=collection/response_test/incident, or anything with a
session_id) are never deleted.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.config import MONITORING_RETENTION_DAYS, RETENTION_BUCKET_MINUTES  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.retention import aggregate_and_prune, safety_report  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--days", type=int, default=MONITORING_RETENTION_DAYS)
    ap.add_argument("--bucket", type=int, default=RETENTION_BUCKET_MINUTES)
    args = ap.parse_args()

    with SessionLocal() as db:
        if args.report or not (args.dry_run or args.apply):
            print(safety_report(db))
            return 0
        result = aggregate_and_prune(db, args.days, args.bucket, dry_run=args.dry_run)
        print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
