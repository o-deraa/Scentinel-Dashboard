# Channel Inspector (P1 bring-up view)

The first dashboard slice. It answers one question: **what does each physical ADC
register actually do?** It does not classify, score or decide anything.

## Why it exists

The firmware has two ADS1115 chips and eight single-ended registers. Only four
are mapped to sensors, and one of those four (MQ-7 on A1) is a proposal. A
dashboard that only rendered four sensor names would hide exactly the evidence
needed to fix a wrong mapping: the movement of an *unmapped* channel when a
sensor is exposed.

So the inspector renders the physical table (8 registers, 2 addresses) and joins
the ML feature table (4 sensors) onto it. Nothing is dropped.

## Data flow

```
device firmware            backend                      browser
POST /telemetry  ->  validate against contracts/telemetry.schema.json
                     store payload verbatim (SQLite)
                     GET /devices/{id}/channels  ->  profile (8 registers)
                                                     + latest raw_channels
                                                     + mapped sensor mV/status
```

Mapping is read from the shared `hardware.profile.example.json`, not hardcoded.
Changing the profile (for example mq7 from A1 to A3) changes the inspector with
no code change and no schema change: the ML feature keys stay `mq2_mv..mq8_mv`.

## Fields shown per register

| Field | Source | Meaning |
|---|---|---|
| adc / address | profile `adc.devices` | which chip, 0x48 or 0x49 |
| channel | fixed a0..a3 | single-ended input |
| sensor | profile `sensors[*].adc_address/channel` | null when unmapped |
| source | profile `sensors[*].source` | verified / reference / proposed / unconfigured |
| raw | telemetry `adc.raw_channels` | unmodified ADC code, kept even when unmapped |
| mv | telemetry `readings.<sensor>_mv` | only for mapped sensors |
| status | telemetry `quality.<sensor>_mv.status` | ok / warming_up / missing / invalid / unverified |
| age | telemetry `quality.<sensor>_mv.age_ms` | age of that reading |

ADC facts strip: model, gain, FSR, data rate, averaging, VDD. When `vdd_mv` is
null it says "unmeasured - input limit unknown" instead of implying a limit it
does not know.

## Run it

```
# 1 backend (port 8010: 8000 is occupied on this machine)
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8010

# 2 simulator, synthetic by default
..\.venv\Scripts\python.exe scripts/simulate.py --url http://127.0.0.1:8010 --count 5

# 3 frontend
cd frontend
npm run dev        # http://localhost:5173, proxies /api to 8010
```

Tests:

```
cd backend && ..\.venv\Scripts\python.exe -m pytest -q      # 14 tests
cd frontend && npx vitest run && npm run build             # 4 tests + build
```

## Isolation rules that the inspector respects

- The synthetic banner appears whenever the last sample's `source` is
  `synthetic`. Those rows are stored but excluded by `db.physical_samples()`,
  so no future training path can pick them up.
- A stale sample dims nothing and is not hidden: the banner says stale, and each
  register keeps its own age.
- `status` is never invented: an unmapped register shows `unverified`, not `ok`.
- No ppm anywhere. Millivolts are shown with the gain that produced them.

## What it does not do yet

- No WebSocket push; the page polls every 2 s.
- No history, no charts, no export.
- No collection sessions, no labels, no training, no model, no actuator command.
- No device write path at all: the API exposes reads plus telemetry ingest.

## Known limitation

Three registers of `0x49` are shown as `unverified` with `raw: null` unless the
device reports them. The firmware does not post telemetry yet (networking is P2),
so live values here come from the simulator or a future HTTP-enabled build.
