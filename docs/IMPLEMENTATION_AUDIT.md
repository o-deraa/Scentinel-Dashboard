# Implementation audit - 2026-12-09

Method: read the actual source of both repositories, ran the suites, then walked
the software workflow end to end against a live server and a browser. Previous
summaries were treated as claims, not evidence.

## Phase mapping

The task brief uses P0-P8; the repository roadmap uses P0-P11. Mapping:

| Brief | Repository phase |
|---|---|
| P0 Foundation and contracts | P0 |
| P1 Firmware and full-stack foundation | P1 |
| P2 Simulator and communication | P2 |
| P3 Monitoring and diagnostics | P3 |
| P4 Collection and datasets | P4 + P5 |
| P5 SVM training and evaluation | P6 |
| P6 Model registry | P7 |
| P7 Live detection and decision | P8 |
| P8 UI/UX and integration testing | P11 (partial) |

## Feature audit

| # | Feature | Status | Evidence |
|---|---|---|---|
| 1 | Centralized hardware profile with 4 evidence levels | IMPLEMENTED_AND_TESTED | profile v2, `gen_profile.py`, `check_contracts.py` source checks, `inspect` endpoint tested |
| 2 | Independent init/fault handling for both ADS1115 | PARTIALLY_IMPLEMENTED | two readers, per-device begin + presence report, `i2c_bus_reassert`; firmware on-target behaviour untestable without the board |
| 3 | Channel Inspector, 8 channels | IMPLEMENTED_AND_TESTED | 8 registers returned, UI renders 8 rows, browser verified |
| 4 | Configurable sensor-to-channel mapping | IMPLEMENTED_AND_TESTED | mapping read from profile at runtime; `test_channel_inspector_*` proves per-channel results follow the profile |
| 5 | Profile inspection/validation/import/export | IMPLEMENTED_AND_TESTED | `/inspect`, `/export`, `/import`; import rejects `verified:true` without measured blocks; 3 tests |
| 6 | USB serial diagnostics independent of Wi-Fi | IMPLEMENTED_BUT_UNTESTED | firmware `serial_diag.cpp` + snapshot/scan; no board to run it on |
| 7 | Sensor Response Test (baseline, chart, min/max/mean/std, response/recovery, CSV) | IMPLEMENTED_AND_TESTED | `stats.analyse_response`, `/response-tests`, UI tab renders chart + stats + CSV; 9 unit + 2 API tests |
| 8 | Explicit disconnected/unconfigured/disabled/stale/saturated/flatline/invalid states | IMPLEMENTED_AND_TESTED | firmware status logic + serial details (host tests); backend `missing/invalid/stale/unverified` paths; simulator scenarios |
| 9 | Non-blocking acquisition and communication | PARTIALLY_IMPLEMENTED | training runs in a thread; ingest is async; firmware is cooperative single-loop, no interrupts/DMA |
| 10 | Profile id + measurement config stored with datasets and models | IMPLEMENTED_AND_TESTED | `CollectionSession.profile_snapshot`, `Model.profile_json` + dataset hash; CSV carries `hardware_profile` |
| 11 | Model compatibility validation against current profile | IMPLEMENTED_AND_TESTED | `ml.compatibility` + 409 on activate; 3 unit tests |
| 12 | Physical actuator activation disabled | IMPLEMENTED_AND_TESTED | firmware flag 0 + actuator gates; no backend route; `actuator_command` always null |
| 13 | Local vs LAN backend configuration | IMPLEMENTED_BUT_UNTESTED | `CORS_ORIGINS` env, bind flag, `docs/LAN_SETUP.md`; LAN path not exercised (no ESP32) |
| 14 | Configurable ESP32 backend URL | PARTIALLY_IMPLEMENTED | documented profile field + simulator `--url`; firmware HTTP client does not exist yet (P2 firmware side) |
| 15 | Frontend API + WebSocket configuration | IMPLEMENTED_AND_TESTED | Vite proxy with `ws: true`, `VITE_API_BASE`/`VITE_WS_URL`, `wsUrl()`; browser showed `ws: open` |
| 16 | Windows firewall + LAN IP instructions | IMPLEMENTED_BUT_UNTESTED | `docs/LAN_SETUP.md`; commands not executed here |
| 17 | Device simulator + isolation | IMPLEMENTED_AND_TESTED | `simulate.py` (6 scenarios), synthetic quarantine test, training 409 without ack |
| 18 | Connection/disconnection handling | PARTIALLY_IMPLEMENTED | stale/offline states + UI banners; no reconnect backoff on the device side (no client yet) |

## Defects found and fixed while auditing

1. `stats.analyse_response` searched recovery after the largest excursion, so a
   sensor that undershoots after the peak never "recovered". Now recovery is the
   first return inside the baseline band after onset.
2. Metrics were reported as `accuracy` even when no honest holdout existed
   (2 sessions). That number was training-set accuracy. Now `accuracy` and
   `macro_f1` are null and `holdout` says why.
3. Vite proxied `/api` HTTP only; the websocket stayed closed. Proxy now has
   `ws: true`, verified `ws: open` in the browser.
4. `api.ts` swallowed a missing `detail` field, producing an empty error string:
   the UI sat on "Loading channels..." forever after a 404. Errors now always
   carry a message.
5. (Earlier in this session, still relevant) SQLite naive datetimes crashed the
   channels/status routes; `as_utc()` normalises them.

## Test results (after fixes)

| Suite | Result |
|---|---|
| firmware host tests | 15/15 |
| firmware build (esp32c3) | SUCCESS, 0 warnings, flash 317419 B, RAM 15556 B |
| contracts check | all pass (shared identity, both schemas, header sync, actuator gates) |
| backend pytest | 25/25 |
| frontend vitest | 8/8 |
| frontend build | tsc + vite OK |
| e2e smoke (live server) | 19/19 checks |

## End-to-end verification performed

Against `uvicorn` on 127.0.0.1:8010 plus a browser at localhost:5173:

- device connection: telemetry accepted, device appears, status live
- disconnection: stale banner after 10 s, prediction suspended
- real-time telemetry: websocket `open`, live view updates by poll + ws
- sensor diagnostics: 8 registers, adc2 unmapped, proposed MQ-7 label
- simulated failures: `disconnect`, `saturation`, `flatline`, `warmup` scenarios
  POSTed; live view reports missing/invalid and blocks inference
- response test: baseline stats, chart, onset detected (+40 mV at 19 s), no recovery
- labelled collection: 2 sessions, 10 samples each, samples tagged at ingest
- dataset management: list with counts/sources/profile, CSV with raw + label
- SVM training: refused synthetic without ack, trained with ack, metrics + holdout note
- model activation: compatibility ok, active flag set
- live inference: ready + label on fresh valid data, `invalid_input` on disconnect
- virtual alarm: `ALARM`/`QUIET` computed, `actuator_command` null every time

## Remaining software tasks

1. Firmware HTTP client + JSON telemetry (P2 firmware side) - the only thing that
   makes a physical device actually post to the backend.
2. Alarm policy: which labels alarm, hysteresis, minimum duration, audit trail
   with acknowledgements (needs your decision - I will not invent it).
3. Session/collection UX: exclusion reasons, notes on datasets, immutable snapshot
   hash shown in the UI.
4. Quantitative model evaluation with >= 3 sessions per class; the honest holdout
   path is untested with real group counts.
5. UI automation (Playwright) for the 7 flows; currently manual browser checks.
6. Long-run soak test of ingest + websocket.

## Remaining physical blockers

ADC VDD; socket-to-sensor confirmation; MQ-7 heater drive; DHT11 GPIO/module;
buzzer GPIO and existence; relay load and coil voltage; measured rails/currents;
per-channel clean-air baselines; chamber geometry. All recorded in
`Scentinel-Firmware/docs/HARDWARE_MAPPING.md`, and the profile refuses to mark
anything verified without measurements.
