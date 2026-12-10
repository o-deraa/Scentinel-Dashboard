"""End-to-end smoke test against a running backend.

Walks the full software workflow the way an operator would:
sessions -> labelled samples -> CSV -> SVM training -> activation -> live
inference -> virtual decision -> events. Uses synthetic data by default and says
so, because this proves the pipeline, not the sensors.

Usage: python scripts/e2e_smoke.py [--url http://127.0.0.1:8010]
"""
from __future__ import annotations

import argparse
import json
import time
import sys
import urllib.error
import urllib.request

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from simulate import make_payload, post  # noqa: E402

BASE = "http://127.0.0.1:8010"


def call(method: str, path: str, body: dict | None = None) -> dict:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(f"{BASE}{path}", data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw = resp.read()
        return json.loads(raw) if raw else {}


def main() -> int:
    global BASE
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=BASE)
    args = ap.parse_args()
    BASE = args.url

    checks = []

    def ok(name: str, cond: bool, detail: str = "") -> None:
        checks.append((name, bool(cond), detail))
        print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

    ok("health", call("GET", "/api/v1/health")["status"] == "ok")

    # start from a known state: no active model, so the no_model assertion below
    # is about the system, not about leftovers from a previous run
    for m in call("GET", "/api/v1/models")["models"]:
        if m["active"]:
            call("POST", f"/api/v1/models/{m['id']}/deactivate")

    # --- two labelled sessions, synthetic source ---------------------------
    # Unique per run: seq is the idempotency key, so a re-run against an existing
    # database would otherwise submit duplicates and collect nothing.
    run = int(time.time())
    sessions = {}
    for label, scenario in (("kayu", "rising"), ("dupa", "normal")):
        dev = f"e2e-{label}"
        post(f"{BASE}/api/v1/devices/{dev}/telemetry",
             make_payload(run * 100 + 1, f"boot-{label}-{run}", dev, "synthetic",
                          "enose-v1-ref", 1000, scenario))
        sid = call("POST", "/api/v1/collection/sessions",
                   {"device_id": dev, "label": label, "phase": "exposure",
                    "operator": "e2e"})["id"]
        for i in range(2, 12):
            post(f"{BASE}/api/v1/devices/{dev}/telemetry",
                 make_payload(run * 100 + i, f"boot-{label}-{run}", dev, "synthetic",
                              "enose-v1-ref", i * 1000, scenario))
        closed = call("POST", f"/api/v1/collection/sessions/{sid}/stop")
        sessions[label] = sid
        ok(f"session {label} collected samples", closed["samples"] >= 10, str(closed))

    # --- channel inspector -------------------------------------------------
    channels = call("GET", "/api/v1/devices/e2e-kayu/channels")
    ok("channel inspector shows 8 registers", channels["register_count"] == 8)
    ok("channel inspector maps 5 sensors", channels["mapped_count"] == 5)
    unmapped = [c for c in channels["channels"] if not c["mapped"]]
    ok("unmapped ADC2 registers are present", len(unmapped) == 3)

    # --- live view without a model ----------------------------------------
    live = call("GET", "/api/v1/devices/e2e-kayu/live")
    ok("no model means no_model, not normal", live["prediction"]["status"] == "no_model")
    ok("actuator command stays null", live["actuator_command"] is None)

    # --- datasets + csv ---------------------------------------------------
    datasets = call("GET", "/api/v1/datasets")["datasets"]
    mine = [d for d in datasets if d["session_id"] in sessions.values()]
    ok("datasets list both sessions", len(mine) == 2)
    ok("dataset carries the hardware profile",
       all(d["hardware_profile"] == "enose-v1-ref" for d in mine))
    csv = urllib.request.urlopen(f"{BASE}/api/v1/datasets/{sessions['kayu']}/csv").read().decode()
    header = csv.splitlines()[0]
    ok("dataset csv has raw and label columns",
       "mq2_raw" in header and header.startswith("received_at,device_id,boot_id,seq,source"),
       header)

    # --- training: synthetic needs explicit acknowledgement ----------------
    try:
        call("POST", "/api/v1/training/jobs", {"session_ids": list(sessions.values())})
        ok("synthetic training refused without acknowledgement", False)
    except urllib.error.HTTPError as exc:
        ok("synthetic training refused without acknowledgement", exc.code == 409)

    trained = call("POST", "/api/v1/training/jobs",
                   {"session_ids": list(sessions.values()), "name": "e2e-svm",
                    "acknowledge_synthetic": True})
    mids = call("GET", "/api/v1/models")["models"]
    ok("training produced a model", any(m["id"] == trained["model_id"] for m in mids))
    ok("metrics reported with honest holdout field",
       "accuracy" in trained["metrics"] and "holdout" in trained["metrics"])

    # --- activation + inference -------------------------------------------
    act = call("POST", f"/api/v1/models/{trained['model_id']}/activate")
    ok("model activated", act["active"] is True and act["compatibility"] == "ok")

    post(f"{BASE}/api/v1/devices/e2e-kayu/telemetry",
         make_payload(run * 100 + 99, f"boot-kayu-{run}", "e2e-kayu", "synthetic",
                      "enose-v1-ref", 99000, "rising"))
    live2 = call("GET", "/api/v1/devices/e2e-kayu/live")
    ok("inference runs on fresh valid data",
       live2["prediction"]["status"] == "ready" and live2["prediction"]["label"],
       json.dumps(live2["prediction"]))
    ok("decision is virtual, actuator still null", live2["actuator_command"] is None)

    post(f"{BASE}/api/v1/devices/e2e-kayu/telemetry",
         make_payload(run * 100 + 100, f"boot-kayu-{run}", "e2e-kayu", "synthetic",
                      "enose-v1-ref", 100000, "disconnect"))
    live3 = call("GET", "/api/v1/devices/e2e-kayu/live")
    ok("disconnected channel blocks inference",
       live3["prediction"]["status"] == "invalid_input", live3["prediction"]["status"])

    events = call("GET", "/api/v1/events")["events"]
    ok("model events recorded", any(e["kind"] == "model" for e in events))

    call("POST", f"/api/v1/models/{trained['model_id']}/deactivate")

    failed = [c for c in checks if not c[1]]
    print(f"\n{len(checks) - len(failed)}/{len(checks)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
