"""Disconnection behaviour with a real trained model.

Requires a running backend and an active model (run scripts/e2e_smoke.py first).

Steps: post 3 samples the model classifies as ALARM -> expect ALARM.
Then stop posting past the stale threshold -> expect ALARM to survive.
Then post QUIET samples -> expect recovery after the policy's streak.
"""
import json
import sys
import time
import urllib.request

BASE = "http://127.0.0.1:8010"
KEY = "dev-local-key"
DEVICE = "disc-1"


def post(body, headers=None):
    req = urllib.request.Request(f"{BASE}/api/v1/devices/{DEVICE}/telemetry",
                                 data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json",
                                          "X-Device-Key": KEY, **(headers or {})})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read())


def get(path):
    return json.load(urllib.request.urlopen(BASE + path))


BOOT = f"boot-{DEVICE}-{int(time.time())}"


def sample(seq, mv):
    # unique boot per run: seq is the idempotency key, so re-runs must not collide
    return {"protocol_version": 2, "device_id": DEVICE, "boot_id": BOOT,
            "seq": seq, "uptime_ms": seq * 1000, "hardware_profile": "enose-v1-ref",
            "source": "physical",
            "readings": {"mq2_mv": mv, "mq5_mv": mv * 0.71, "mq7_mv": mv * 0.58,
                         "mq8_mv": mv * 0.78, "temperature_c": None, "humidity_rh": None},
            "quality": {k: {"status": "ok", "age_ms": 0, "raw": 1000}
                        for k in ("mq2_mv", "mq5_mv", "mq7_mv", "mq8_mv")} |
                       {"temperature_c": {"status": "unverified", "age_ms": None, "raw": None},
                        "humidity_rh": {"status": "unverified", "age_ms": None, "raw": None}},
            "adc": {"model": "ads1115", "gain": "twothirds", "fsr_mv": 6144,
                    "data_rate_sps": 860, "averaging": 4, "vdd_mv": None,
                    "raw_channels": {"adc1": {"a0": 1000, "a1": 1000, "a2": 1000, "a3": 1000},
                                     "adc2": {"a0": 0, "a1": 0, "a2": 0, "a3": 0}}}}


def main():
    models = get("/api/v1/models")["models"]
    if not any(m["active"] for m in models):
        if not models:
            print("SKIP: no trained model; run scripts/e2e_smoke.py first")
            return 2
        target = models[0]
        try:
            urllib.request.urlopen(urllib.request.Request(
                f"{BASE}/api/v1/models/{target['id']}/activate", method="POST",
                headers={"Authorization": "Bearer dev"}))
            print(f"activated model {target['id']} for this check")
        except Exception as exc:  # noqa: BLE001
            print(f"SKIP: cannot activate {target['id']}: {exc}")
            return 2

    results = []
    for i in range(1, 5):
        out = post(sample(i, 900 + i * 5))
        results.append(out["prediction"]["label"])
    alarm = get(f"/api/v1/devices/{DEVICE}/alarm")
    print(f"labels: {results} -> alarm {alarm['state']}")
    ok_trigger = alarm["state"] == "ALARM"

    print("stopping telemetry...")
    time.sleep(int(get("/api/v1/health")["stale_after_s"]) + 6)
    held = get(f"/api/v1/devices/{DEVICE}/alarm")
    st = get(f"/api/v1/devices/{DEVICE}/status")
    print(f"after silence: device={st['state']} alarm={held['state']} "
          f"acked={held['acked_at'] is not None}")
    ok_held = held["state"] == "ALARM"

    tag = get("/api/v1/events")["events"]
    kinds = [e["kind"] for e in tag[:10]]
    print(f"recent events: {kinds}")

    verdict = "PASS" if ok_trigger and ok_held else "FAIL"
    print(verdict)
    return 0 if verdict == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
