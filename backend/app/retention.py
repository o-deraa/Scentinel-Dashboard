"""Telemetry retention: aggregate ordinary monitoring data, then drop it.

Never touches research data:
- kind == "collection" (intentional research session)
- kind == "response_test"
- kind == "incident"
- any row with a session_id, defensively, even if kind is wrong

Defaults come from the environment and are documented in docs/RETENTION.md.
"""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import HourlyAggregate, Sample, as_utc, utcnow

PROTECTED_KINDS = ("collection", "response_test", "incident")
SENSORS = ("mq2", "mq5", "mq7", "mq8")


def _bucket_start(dt, minutes: int):
    dt = as_utc(dt)
    minute = (dt.minute // minutes) * minutes
    return dt.replace(minute=minute, second=0, microsecond=0)


def aggregate_and_prune(db: Session, days: int, bucket_minutes: int,
                        dry_run: bool = False) -> dict:
    cutoff = utcnow() - timedelta(days=days)
    rows = db.execute(
        select(Sample).where(Sample.kind == "monitoring", Sample.received_at < cutoff)
        .order_by(Sample.received_at)
    ).scalars().all()
    rows = [r for r in rows if r.session_id is None]

    buckets: dict[tuple, dict] = {}
    for sample in rows:
        payload = sample.as_dict()
        readings = payload.get("readings") or {}
        for sensor in SENSORS:
            mv = readings.get(f"{sensor}_mv")
            if mv is None:
                continue
            key = (sample.device_id, sensor, _bucket_start(sample.received_at, bucket_minutes))
            agg = buckets.setdefault(key, {"n": 0, "values": []})
            agg["n"] += 1
            agg["values"].append(float(mv))

    written = 0
    for (device_id, sensor, bucket), agg in buckets.items():
        existing = db.execute(
            select(HourlyAggregate).where(HourlyAggregate.device_id == device_id,
                                          HourlyAggregate.sensor == sensor,
                                          HourlyAggregate.bucket_start == bucket)
        ).scalar_one_or_none()
        values = agg["values"]
        if existing is None:
            if not dry_run:
                db.add(HourlyAggregate(device_id=device_id, sensor=sensor,
                                       bucket_start=bucket, n=agg["n"],
                                       mv_min=min(values), mv_max=max(values),
                                       mv_mean=sum(values) / len(values)))
            written += 1
        elif not dry_run:
            # merge without losing the older window
            total = existing.n + agg["n"]
            existing.mv_mean = (existing.mv_mean * existing.n + sum(values)) / total
            existing.mv_min = min(existing.mv_min, min(values))
            existing.mv_max = max(existing.mv_max, max(values))
            existing.n = total
            written += 1

    if not dry_run:
        for sample in rows:
            db.delete(sample)
        db.commit()

    return {
        "scanned": len(rows),
        "aggregates_written": written,
        "deleted": 0 if dry_run else len(rows),
        "cutoff": cutoff.isoformat(),
        "dry_run": dry_run,
        "protected_kinds": list(PROTECTED_KINDS),
    }


def safety_report(db: Session) -> dict:
    """What would be protected, for the operator to see before enabling pruning."""
    total = db.execute(select(Sample)).scalars().all()
    by_kind: dict[str, int] = {}
    for s in total:
        by_kind[s.kind] = by_kind.get(s.kind, 0) + 1
    return {"total": len(total), "by_kind": by_kind,
            "protected": sum(by_kind.get(k, 0) for k in PROTECTED_KINDS)}
