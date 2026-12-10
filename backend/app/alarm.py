"""Virtual alarm policy: separate from the SVM, versioned, editable.

Invariants:
- Unavailable data never counts as evidence of safety. A missing model, stale
  reading or invalid input moves the state to UNKNOWN, and never clears ALARM.
- An active alarm is not cleared by device disconnection. Only consecutive fresh
  QUIET predictions (or an operator acknowledgement, which records who/when but
  does not by itself declare the air safe) change it.
- Physical actuation stays disabled regardless of policy content.
"""
from __future__ import annotations

import copy
import json
import os
from datetime import datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import ALARM_POLICY_PATH
from .db import AlarmEvent, AlarmState, as_utc, utcnow

STATES = ("QUIET", "ALARM", "UNKNOWN")
TRANSITIONS = {"trigger", "recovery", "ack", "state_change"}


class PolicyError(Exception):
    pass


def load_policy(path: Path | None = None) -> dict:
    p = Path(path or ALARM_POLICY_PATH)
    policy = json.loads(p.read_text(encoding="utf-8"))
    validate_policy(policy)
    return policy


def validate_policy(policy: dict) -> None:
    errors = []
    if not isinstance(policy.get("version"), int):
        errors.append("version must be an integer")
    cmap = policy.get("class_map")
    if not isinstance(cmap, dict) or not cmap:
        errors.append("class_map must be a non-empty object")
    else:
        bad = {k: v for k, v in cmap.items() if v not in ("QUIET", "ALARM")}
        if bad:
            errors.append(f"class_map values must be QUIET or ALARM: {bad}")
    defaults = policy.get("defaults") or {}
    if not isinstance(defaults.get("trigger_consecutive"), int) or defaults.get("trigger_consecutive", 0) < 1:
        errors.append("trigger_consecutive must be >= 1")
    if not isinstance(defaults.get("recovery_consecutive"), int) or defaults.get("recovery_consecutive", 0) < 1:
        errors.append("recovery_consecutive must be >= 1")
    if defaults.get("actuation_enabled"):
        errors.append("actuation_enabled must stay false: physical actuation is not authorised")
    if policy.get("unmapped_class", "UNKNOWN") not in ("UNKNOWN", "WARNING"):
        errors.append("unmapped_class must be UNKNOWN or WARNING")
    if errors:
        raise PolicyError("; ".join(errors))


def save_policy(new_policy: dict, path: Path | None = None) -> dict:
    """Write a new version, keeping the previous file beside it as .vN.bak."""
    target = Path(path or ALARM_POLICY_PATH)
    current = load_policy(target) if target.is_file() else {"version": 0}
    candidate = copy.deepcopy(new_policy)
    candidate["version"] = int(current.get("version", 0)) + 1
    candidate.setdefault("defaults", {})
    # validate BEFORE forcing: enabling actuation must be an error, not a
    # silent rewrite that hides a mistaken edit.
    validate_policy(candidate)
    candidate["defaults"]["actuation_enabled"] = False
    if target.is_file():
        # history goes with the runtime data, not into the source tree
        from .config import DATA_DIR
        history = DATA_DIR / "policy_history"
        history.mkdir(parents=True, exist_ok=True)
        backup = history / f"{target.stem}.v{current.get('version')}.json"
        backup.write_bytes(target.read_bytes())
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(candidate, indent=2) + "\n", encoding="utf-8")
    return candidate


def classify(policy: dict, label: str | None) -> str:
    if label is None:
        return policy.get("unmapped_class", "UNKNOWN")
    # Aliases must survive label casing/spacing: datasets and device operators
    # type labels by hand.
    return policy["class_map"].get(str(label).strip().lower(),
                                   policy.get("unmapped_class", "UNKNOWN"))


def get_or_create_state(db: Session, device_id: str) -> AlarmState:
    state = db.get(AlarmState, device_id)
    if state is None:
        now = utcnow()
        state = AlarmState(device_id=device_id, state="UNKNOWN", since=now, updated_at=now,
                           policy_version=0, alarm_streak=0, quiet_streak=0)
        db.add(state)
        db.flush()
    return state


def evaluate(db: Session, device_id: str, prediction: dict, policy: dict,
             now: datetime | None = None, *, fresh: bool = True) -> dict:
    """Apply one prediction to the state machine and persist the result.

    `fresh=False` is used for buffered/backfilled samples: they are recorded but
    never change alarm state.
    """
    now = now or utcnow()
    state = get_or_create_state(db, device_id)
    before = state.state
    events: list[dict] = []
    reason = "ok"
    actuation = False  # hardcoded: policy content cannot enable hardware

    if not fresh:
        state.updated_at = now
        db.flush()
        return {"state": before, "changed": False, "events": [], "reason": "buffered_sample_ignored",
                "actuation": actuation}

    status = prediction.get("status")
    label = prediction.get("label")

    if status != "ready" or label is None:
        # unavailable data: never evidence of safety
        if before == "ALARM":
            reason = "alarm_held_unavailable_data"
            state.last_status = status
            state.last_label = label
        else:
            reason = "unavailable_data"
            if before != "UNKNOWN":
                events.append({"kind": "state_change", "from": before, "to": "UNKNOWN",
                               "reason": reason})
            state.state = "UNKNOWN"
            state.since = now
        state.updated_at = now
    else:
        verdict = classify(policy, label)
        state.last_label = label
        state.last_status = status
        if verdict == "ALARM":
            state.alarm_streak += 1
            state.quiet_streak = 0
            need = policy["defaults"]["trigger_consecutive"]
            if state.state != "ALARM" and state.alarm_streak >= need:
                events.append({"kind": "trigger", "from": before, "to": "ALARM",
                               "reason": f"{state.alarm_streak} consecutive ALARM predictions"})
                state.state = "ALARM"
                state.since = now
        elif verdict == "QUIET":
            if state.state == "ALARM":
                state.quiet_streak += 1
                state.alarm_streak = 0
                need = policy["defaults"]["recovery_consecutive"]
                if state.quiet_streak >= need:
                    events.append({"kind": "recovery", "from": before, "to": "QUIET",
                                   "reason": f"{state.quiet_streak} consecutive QUIET predictions"})
                    state.state = "QUIET"
                    state.since = now
                    state.acked_at = None
                    state.acked_by = None
            else:
                state.quiet_streak += 1
                state.alarm_streak = 0
                if state.state != "QUIET":
                    events.append({"kind": "state_change", "from": before, "to": "QUIET",
                                   "reason": "first QUIET prediction"})
                    state.state = "QUIET"
                    state.since = now
        else:  # UNKNOWN / WARNING
            if state.state != "ALARM":
                state.state = "UNKNOWN"
                state.since = now
            state.alarm_streak = 0
            state.quiet_streak = 0
            reason = "unmapped_class"

    state.policy_version = int(policy.get("version", 0))
    state.updated_at = now
    changed = state.state != before
    for ev in events:
        db.add(AlarmEvent(device_id=device_id, at=now, kind=ev["kind"],
                          from_state=ev["from"], to_state=ev["to"], label=label,
                          model_id=prediction.get("model_id"),
                          policy_version=state.policy_version,
                          detail=json.dumps({"reason": ev.get("reason")})))
    db.flush()
    return {
        "state": state.state,
        "changed": changed,
        "events": events,
        "reason": reason,
        "alarm_streak": state.alarm_streak,
        "quiet_streak": state.quiet_streak,
        "actuation": actuation,
    }


def acknowledge(db: Session, device_id: str, by: str, note: str = "") -> dict:
    state = get_or_create_state(db, device_id)
    if state.state != "ALARM":
        return {"acknowledged": False, "reason": f"state is {state.state}; nothing to ack"}
    now = utcnow()
    state.acked_at = now
    state.acked_by = by
    db.add(AlarmEvent(device_id=device_id, at=now, kind="ack", from_state="ALARM",
                      to_state="ALARM", label=state.last_label,
                      model_id=None, policy_version=state.policy_version,
                      detail=json.dumps({"by": by, "note": note})))
    db.flush()
    # Acknowledging does not clear the alarm: the air is not declared safe.
    return {"acknowledged": True, "state": state.state, "acked_by": by,
            "acked_at": now.isoformat()}


def state_view(db: Session, device_id: str) -> dict:
    state = db.get(AlarmState, device_id)
    policy = load_policy()
    if state is None:
        return {"device_id": device_id, "state": "UNKNOWN", "since": None,
                "alarm_streak": 0, "quiet_streak": 0, "last_label": None,
                "last_status": None, "acked_at": None, "acked_by": None,
                "policy": {"version": policy.get("version"), "name": policy.get("name")},
                "actuation_enabled": False}
    return {
        "device_id": device_id, "state": state.state,
        "since": as_utc(state.since).isoformat(),
        "alarm_streak": state.alarm_streak, "quiet_streak": state.quiet_streak,
        "last_label": state.last_label, "last_status": state.last_status,
        "acked_at": as_utc(state.acked_at).isoformat() if state.acked_at else None,
        "acked_by": state.acked_by,
        "policy": {"version": policy.get("version"), "name": policy.get("name")},
        "actuation_enabled": False,
    }


def events_for(db: Session, device_id: str, limit: int = 50) -> list[dict]:
    rows = db.execute(select(AlarmEvent).where(AlarmEvent.device_id == device_id)
                      .order_by(AlarmEvent.id.desc()).limit(limit)).scalars().all()
    return [{"id": e.id, "at": as_utc(e.at).isoformat(), "kind": e.kind,
             "from": e.from_state, "to": e.to_state, "label": e.label,
             "policy_version": e.policy_version, "detail": e.as_dict()} for e in rows]


def mark_unavailable(db, device_id: str, reason: str = "no_fresh_telemetry",
                    now=None) -> dict:
    """Staleness transition: a disconnect is not evidence of clean air.

    An existing ALARM survives; any other state becomes UNKNOWN. Recorded once.
    """
    from datetime import datetime
    now = now or utcnow()
    state = get_or_create_state(db, device_id)
    before = state.state
    if before == "ALARM":
        state.updated_at = now
        db.flush()
        return {"state": "ALARM", "changed": False, "reason": "alarm_held_no_telemetry"}
    if before == "UNKNOWN":
        state.updated_at = now
        db.flush()
        return {"state": "UNKNOWN", "changed": False, "reason": reason}
    state.state = "UNKNOWN"
    state.since = now
    state.updated_at = now
    state.alarm_streak = 0
    state.quiet_streak = 0
    db.add(AlarmEvent(device_id=device_id, at=now, kind="state_change",
                      from_state=before, to_state="UNKNOWN", label=state.last_label,
                      model_id=None, policy_version=state.policy_version,
                      detail=json.dumps({"reason": reason})))
    db.flush()
    return {"state": "UNKNOWN", "changed": True, "reason": reason}
