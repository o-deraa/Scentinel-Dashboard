"""Channel Inspector: the physical channel table, not the ML feature table.

Eight registers exist (two ADS1115 x four channels). Four are mapped; the rest
stay visible, because an unmapped channel that moves is the evidence that
corrects the mapping.
"""
from __future__ import annotations

from datetime import datetime, timezone

from .config import STALE_AFTER_S
from .db import as_utc

CHANNELS = ("a0", "a1", "a2", "a3")
CHANNEL_INDEX = {name: i for i, name in enumerate(CHANNELS)}
SENSOR_KEYS = ("mq2", "mq5", "mq7", "mq8", "mq135", "mq138")


def _age_seconds(sample) -> float | None:
    if sample is None:
        return None
    return (datetime.now(timezone.utc) - as_utc(sample.received_at)).total_seconds()


def build_channels(profile: dict, sample=None) -> dict:
    payload = sample.as_dict() if sample is not None else {}
    raw_block = (payload.get("adc") or {}).get("raw_channels") or {}
    quality = payload.get("quality") or {}
    readings = payload.get("readings") or {}
    age = _age_seconds(sample)

    by_slot: dict[tuple[int, int], tuple[str, dict]] = {}
    for key in SENSOR_KEYS:
        s = (profile.get("sensors") or {}).get(key) or {}
        if not s.get("enabled"):
            continue
        addr, ch = s.get("adc_address"), s.get("adc_channel")
        if addr is None or ch is None:
            continue
        by_slot[(int(addr), int(ch))] = (key, s)

    # Reserved sockets come from the layout, not only from disabled sensor
    # entries: S5 has no sensor at all, yet it is still a reservation.
    layout = profile.get("sockets") or {}
    reserved = [{"socket": sock, "sensor": None}
                for sock, key in layout.items()
                if isinstance(key, str) and key == "reserved"]
    reserved += [{"socket": s.get("socket"), "sensor": k}
                 for k, s in (profile.get("sensors") or {}).items()
                 if s.get("reserved") and s.get("socket")]
    reserved = [r for r in {r["socket"]: r for r in reserved}.values()]

    registers = []
    for dev in profile.get("adc", {}).get("devices", []):
        address = int(dev["address"])
        dev_raw = raw_block.get(dev["name"]) or {}
        for ch_name in CHANNELS:
            idx = CHANNEL_INDEX[ch_name]
            sensor = by_slot.get((address, idx))
            sensor_key = sensor[0] if sensor else None
            q = quality.get(f"{sensor_key}_mv") if sensor_key else None
            registers.append({
                "adc": dev["name"], "address": address,
                "address_hex": f"0x{address:02X}",
                "channel": ch_name, "channel_index": idx,
                "sensor": sensor_key,
                "socket": (sensor[1].get("socket") if sensor else None),
                "socket_source": (sensor[1].get("socket_source") if sensor else None),
                "sensor_source": sensor[1].get("source") if sensor else "unconfigured",
                "mapped": sensor_key is not None,
                "raw": dev_raw.get(ch_name),
                "mv": readings.get(f"{sensor_key}_mv") if sensor_key else None,
                "status": (q or {}).get("status", "unverified"),
                "age_ms": (q or {}).get("age_ms"),
                "sample_age_s": age,
                "stale": age is None or age > STALE_AFTER_S,
            })

    return {
        "profile_id": profile.get("profile_id"),
        "verified": bool(profile.get("verified")),
        "adc": {
            "model": profile.get("adc", {}).get("model"),
            "gain": profile.get("adc", {}).get("gain"),
            "fsr_mv": profile.get("adc", {}).get("fsr_mv"),
            "data_rate_sps": profile.get("adc", {}).get("data_rate_sps"),
            "averaging": profile.get("adc", {}).get("averaging"),
            "vdd_mv": profile.get("adc", {}).get("vdd_mv"),
            "source": profile.get("adc", {}).get("source"),
        },
        "devices": profile.get("adc", {}).get("devices", []),
        "mapped_count": sum(1 for r in registers if r["mapped"]),
        "register_count": len(registers),
        "sample": None if sample is None else {
            "source": sample.source,
            "received_at": as_utc(sample.received_at).isoformat(),
            "boot_id": sample.boot_id, "seq": sample.seq,
            "stale": (age or 0) > STALE_AFTER_S,
        },
        "channels": registers,
        "sockets": profile.get("sockets"),
        "reserved_sockets": reserved,
    }
