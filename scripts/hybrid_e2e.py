"""Hybrid integration test against the real Supabase project.

Uses an admin-generated magic link to obtain a real operator session (no password
is known or changed), then runs the authenticated workflow end to end.

  python scripts/hybrid_e2e.py
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "scripts"))

from run_backend import ENV_FILE, load_env  # noqa: E402

load_env(ENV_FILE)

BASE = os.environ.get("SCENTINEL_BASE", "http://127.0.0.1:8010")
DEVICE_KEY = os.environ["SCENTINEL_DEVICE_KEY"]
RUN = int(time.time())


def admin_token() -> str:
    from supabase import create_client
    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    user = client.auth.admin.list_users()[0]
    link = client.auth.admin.generate_link({"type": "magiclink", "email": user.email})
    body = json.dumps({"type": "magiclink",
                       "token_hash": link.properties.hashed_token}).encode()
    req = urllib.request.Request(f"{os.environ['SUPABASE_URL']}/auth/v1/verify", data=body,
                                 method="POST", headers={
                                     "apikey": os.environ["SUPABASE_SECRET_KEY"],
                                     "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read())["access_token"]


def call(path, method="GET", body=None, token=None, device_key=False):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if device_key:
        headers["X-Device-Key"] = DEVICE_KEY
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body is not None else None, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            try:
                return r.status, json.loads(raw or b"{}")
            except ValueError:
                return r.status, raw.decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:200]


def sample(seq, device, boot, base_mv):
    return {
        "protocol_version": 2, "device_id": device, "boot_id": boot, "seq": seq,
        "uptime_ms": seq * 1000, "hardware_profile": "enose-v1-ref", "source": "synthetic",
        "readings": {"mq2_mv": base_mv + seq, "mq5_mv": base_mv * 0.8,
                     "mq7_mv": base_mv * 0.55, "mq8_mv": base_mv * 0.7,
                     "temperature_c": None, "humidity_rh": None},
        "quality": {k: {"status": "ok", "age_ms": 0, "raw": 900}
                    for k in ("mq2_mv", "mq5_mv", "mq7_mv", "mq8_mv")} |
                   {"temperature_c": {"status": "unverified", "age_ms": None, "raw": None},
                    "humidity_rh": {"status": "unverified", "age_ms": None, "raw": None}},
        "adc": {"model": "ads1115", "gain": "twothirds", "fsr_mv": 6144,
                "data_rate_sps": 860, "averaging": 4, "vdd_mv": None,
                "raw_channels": {"adc1": {"a0": 900, "a1": 900, "a2": 900, "a3": 900},
                                 "adc2": {"a0": 0, "a1": 0, "a2": 0, "a3": 0}}},
    }


def main() -> int:
    tok = admin_token()
    checks = []

    def ok(name, cond, detail=""):
        checks.append(cond)
        print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

    s, _ = call("/api/v1/devices")
    ok("anonymous read is refused", s == 401, str(s))
    s, cfg = call("/api/v1/devices", token=tok)
    ok("authenticated read succeeds", s == 200, str(s)[:80])
    ok("backend reports jwt mode", call("/api/v1/health")[1].get("auth_mode") == "jwt")

    sessions = {}
    for label, base_mv in (("kayu", 800), ("dupa", 200)):
        dev = f"hx-{label}-{RUN}"
        body = sample(1, dev, f"hb-{label}-{RUN}", base_mv)
        s, _ = call(f"/api/v1/devices/{dev}/telemetry", "POST", body, device_key=True)
        ok(f"ingest {label} accepted", s == 200, str(s))
        s, sess = call("/api/v1/collection/sessions", "POST",
                       {"device_id": dev, "label": label, "phase": "exposure",
                        "operator": "integration"}, token=tok)
        ok(f"session {label} created", s == 200, str(sess)[:80])
        for i in range(2, 12):
            call(f"/api/v1/devices/{dev}/telemetry", "POST",
                 sample(i, dev, f"hb-{label}-{RUN}", base_mv), device_key=True)
        s, closed = call(f"/api/v1/collection/sessions/{sess['id']}/stop", "POST", token=tok)
        ok(f"session {label} closed with samples", s == 200 and closed.get("samples", 0) >= 10,
           str(closed))
        sessions[label] = sess["id"]

    s, ds = call("/api/v1/datasets", token=tok)
    ok("datasets carry a hash", s == 200 and all(d.get("immutable_hash") for d in ds["datasets"]))
    s, csv = call(f"/api/v1/datasets/{sessions['kayu']}/csv", token=tok)
    ok("dataset csv exported", s == 200 and "mq2_raw" in csv, str(s))
    s, _ = call(f"/api/v1/datasets/{sessions['kayu']}/csv")
    ok("dataset csv is refused without token", s == 401, str(s))

    s, trained = call("/api/v1/training/jobs", "POST",
                      {"session_ids": list(sessions.values()), "name": f"hybrid-e2e-{RUN}",
                       "acknowledge_synthetic": True}, token=tok)
    ok("training produced a model", s == 200, str(trained)[:150])
    if s != 200:
        print("cannot continue without a model")
        return 1
    mid = trained["model_id"]
    ok("model stored in supabase", trained.get("storage_backend") == "supabase",
       str(trained.get("storage_backend")))
    ok("artifact has a sha256", bool(trained.get("artifact_sha256")))

    s, act = call(f"/api/v1/models/{mid}/activate", "POST", token=tok)
    ok("activation accepted", s == 200 and act.get("active") is True, str(act)[:100])

    dev = f"hx-live-{RUN}"
    body = sample(1, dev, f"hl-{RUN}", 700)
    s, out = call(f"/api/v1/devices/{dev}/telemetry", "POST", body, device_key=True)
    ok("inference runs on hybrid", s == 200 and out["prediction"]["status"] == "ready",
       str(out)[:120] if s == 200 else str(out))
    s, live = call(f"/api/v1/devices/{dev}/live", token=tok)
    ok("live view uses the activated model", s == 200 and live["prediction"]["status"] == "ready")
    ok("actuator command stays null", live.get("actuator_command") is None)

    print(f"\n{sum(checks)}/{len(checks)} checks passed")
    print(json.dumps({"model_id": mid, "sessions": sessions, "run": RUN}))
    return 0 if all(checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
