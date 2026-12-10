"""Statistics for channels and response tests. Pure functions, no I/O."""
from __future__ import annotations

import csv
import io
import math
from statistics import mean, pstdev


def describe(values: list[float]) -> dict:
    if not values:
        return {"n": 0, "min": None, "max": None, "mean": None, "std": None}
    return {
        "n": len(values),
        "min": round(min(values), 2),
        "max": round(max(values), 2),
        "mean": round(mean(values), 2),
        "std": round(pstdev(values), 3) if len(values) > 1 else 0.0,
    }


def series(samples, sensor: str) -> list[dict]:
    """(relative ms, mv, raw) for one sensor, skipping samples without a value."""
    if not samples:
        return []
    t0 = samples[0].received_at
    out = []
    for s in samples:
        p = s.as_dict()
        q = (p.get("quality") or {}).get(f"{sensor}_mv") or {}
        mv = (p.get("readings") or {}).get(f"{sensor}_mv")
        out.append({
            "t_ms": int((s.received_at - t0).total_seconds() * 1000),
            "mv": mv,
            "raw": q.get("raw"),
            "status": q.get("status", "unverified"),
        })
    return out


def analyse_response(points: list[dict], baseline_ms: int) -> dict:
    """Baseline stats, peak, response onset and recovery.

    Deliberately conservative: "response" means the reading left the baseline
    band (mean +/- 3 sigma, or 10 % of baseline if sigma is tiny), and "recovery"
    means it came back inside that band. Nothing here is a calibration.
    """
    usable = [p for p in points if p["mv"] is not None and p["status"] == "ok"]
    baseline = [p["mv"] for p in usable if p["t_ms"] <= baseline_ms]
    rest = [p for p in usable if p["t_ms"] > baseline_ms]

    base = describe(baseline)
    if not baseline or not rest:
        return {"baseline": base, "response": None, "recovery": None,
                "detail": "not_enough_data", "n_usable": len(usable)}

    band = max(3.0 * (base["std"] or 0.0), 0.10 * abs(base["mean"] or 0.0))
    low, high = base["mean"] - band, base["mean"] + band

    onset = next((p for p in rest if abs(p["mv"] - base["mean"]) > band), None)
    after = [p for p in rest if onset is None or p["t_ms"] >= onset["t_ms"]]
    peak = max(after, key=lambda p: p["mv"]) if after else None
    trough = min(after, key=lambda p: p["mv"]) if after else None
    # Recovery = first return inside the baseline band after the response onset.
    # Searching after the peak would be wrong whenever the sensor undershoots.
    recovery = None
    if onset is not None:
        tail = [p for p in after if p["t_ms"] > onset["t_ms"] and p["t_ms"] > baseline_ms]
        recovery = next((p for p in tail if low <= p["mv"] <= high), None)

    exposure = [p["mv"] for p in after]
    return {
        "baseline": base,
        "baseline_band_mv": round(band, 2),
        "band_low_mv": round(low, 2),
        "band_high_mv": round(high, 2),
        "exposure": describe(exposure),
        "response": None if onset is None else {
            "t_ms": onset["t_ms"], "mv": onset["mv"],
            "delta_mv": round(onset["mv"] - base["mean"], 2),
            "latency_ms": onset["t_ms"] - baseline_ms,
        },
        "peak": None if peak is None else {
            "t_ms": peak["t_ms"], "mv": peak["mv"],
            "delta_mv": round(peak["mv"] - base["mean"], 2),
        },
        "trough": None if trough is None else {
            "t_ms": trough["t_ms"], "mv": trough["mv"],
            "delta_mv": round(trough["mv"] - base["mean"], 2),
        },
        "recovery": None if recovery is None else {
            "t_ms": recovery["t_ms"],
            "recovery_ms": recovery["t_ms"] - (onset["t_ms"] if onset else baseline_ms),
            "within_band": True,
        },
        "recovered": recovery is not None,
        "n_usable": len(usable),
        "detail": "ok" if onset is not None else "no_response_detected",
    }


def csv_bytes(header: list[str], rows: list[list]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(rows)
    return buf.getvalue().encode("utf-8")


def trend_label(values: list[float]) -> str:
    """Very small helper for the UI: rising / falling / flat."""
    if len(values) < 3:
        return "unknown"
    a, b = values[0], values[-1]
    span = max(abs(a), 1.0)
    if b - a > 0.05 * span:
        return "rising"
    if a - b > 0.05 * span:
        return "falling"
    return "flat"


def is_flat(values: list[float]) -> bool:
    return len(values) > 4 and max(values) == min(values)


def to_float(value) -> float | None:
    try:
        if value is None or (isinstance(value, float) and math.isnan(value)):
            return None
        return float(value)
    except (TypeError, ValueError):
        return None
