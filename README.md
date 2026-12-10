# Scentinel-Dashboard

Backend + frontend for the Scentinel electronic nose: telemetry ingest,
diagnostics, collection, SVM training, model registry and live (virtual)
detection. Actuator output is not implemented anywhere.

## Run it locally

```
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8010

# in another terminal
..\.venv\Scripts\python.exe scripts\simulate.py --count 5

cd frontend && npm run dev      # http://localhost:5173
```

Port 8010 because 8000 is occupied on this machine. The Vite dev server proxies
`/api` (including the websocket) to 8010.

For a physical ESP32 on the LAN, see `docs/LAN_SETUP.md`: bind `0.0.0.0`, add a
firewall rule for TCP 8010 on the Private profile, and point the device at
`http://<host-ip>:8010`.

## UI tabs

| Tab | Shows |
|---|---|
| Live | latest readings per sensor, quality status, active model, prediction, virtual decision, actuator disabled |
| Channels | all 8 ADC registers on both ADS1115s, mapped or not, with raw codes and evidence source |
| Response | baseline/exposure statistics, live trace, response/peak/recovery, CSV export |
| Collect | start/stop a labelled session, list sessions |
| Datasets | per-session dataset list, CSV download, select sessions for training |
| Models | train SVM on selected sessions, metrics, activate/deactivate |
| Profile | evidence levels, validation warnings, JSON import/export |

## API

| Route | Purpose |
|---|---|
| POST `/api/v1/devices/{id}/telemetry` | validated ingest, `X-Device-Key`, idempotent on boot_id+seq, attaches to the open session, runs inference |
| GET `/api/v1/devices` `/status` `/live` | device list, live/stale/no_data, last prediction |
| GET `/api/v1/devices/{id}/channels` | Channel Inspector (8 registers) |
| GET/POST `/api/v1/hardware/profile` `.../inspect` `.../export` `.../import` | profile inspection, validation, JSON import/export |
| POST `/api/v1/devices/{id}/response-tests`, GET `/response-tests/{id}`, `/csv` | response tests |
| POST `/api/v1/collection/sessions`, POST `/{id}/stop`, GET list | collection |
| GET `/api/v1/datasets`, `/datasets/{id}/csv` | datasets |
| POST `/api/v1/training/jobs` | SVM training (async, does not block ingest) |
| GET `/api/v1/models`, POST `/{id}/activate` `/deactivate` | registry |
| GET `/api/v1/events` | detections, model actions |
| WS `/api/v1/ws` | telemetry push |

## Rules the backend enforces

- Telemetry validated against `contracts/telemetry.schema.json`; `status: ok` with
  a null value is rejected.
- Payloads stored verbatim, raw ADC codes included; nothing clipped.
- Synthetic rows are quarantined: training on a synthetic-only selection returns
  409 unless `acknowledge_synthetic=true`, and the model is marked `synthetic`.
- Prediction status is `no_model` when nothing is active, `invalid_input` or
  `stale` when features are unusable. Never `normal`.
- Activation fails with 409 if the model's stored profile or sensor mapping no
  longer matches the current profile.
- Profile import rejects `verified: true` unless every block is
  `physically_verified`. Reference-derived values cannot be promoted by JSON.
- No actuator route exists. Inference returns a virtual decision only.

## Tests

```
cd backend && ..\.venv\Scripts\python.exe -m pytest -q     # 25 passed
cd frontend && npx vitest run && npm run build             # 8 passed, build ok
..\.venv\Scripts\python.exe scripts\e2e_smoke.py           # 19 checks against a running server
```

## Layout

```
contracts/                  shared with firmware, byte-identical
hardware.profile.example.json  shared profile with evidence levels
backend/app/                FastAPI app: main, db, ml, stats, channels, profile_io
backend/tests/              pytest suite
scripts/simulate.py         device simulator with fault scenarios
scripts/e2e_smoke.py        end-to-end workflow check
frontend/src/               React + TS, 7 tabs
docs/                       protocol, methodology, channel inspector, LAN setup
```

## Not implemented

Firmware HTTP client (P2 firmware side), alarm policy and audit trail (P9),
long-run stability tests, UI automation, quantitative BLE/WiFi soak tests.
Everything that needs the physical board stays blocked until it is measured.
