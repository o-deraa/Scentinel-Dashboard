# Stabilization and integration readiness (2026-12-10)

Scope: security hardening, honest evaluation, git baseline, hardware bring-up
guide, Supabase checklist. No commit, push, flash, deploy, tunnel or account.

## 1. Confirmed issues and fixes

| # | Issue | Fix | Test |
|---|---|---|---|
| 1 | Dev auth bypass could coexist with hybrid config (Postgres, Supabase storage, non-local CORS, JWKS). Fail-open by default. | `config.validate_runtime()`; startup raises and refuses to boot on unsafe combinations. | `test_security.py` (6 config cases) |
| 2 | GET endpoints had no auth at all; only writes were protected. WebSocket opened without any check whenever auth_mode was not `jwt`. | Middleware requires a valid bearer token for every HTTP route in JWT mode, except `/health`, device telemetry (device key) and `/ws`. | `test_jwt_mode_blocks_reads`, `test_jwt_mode_keeps_health_open` |
| 3 | WS token passed as `?token=`, leaking into access logs and history. | Token now comes from the `Authorization` header or the first WS frame; query token removed. | `test_ws_requires_first_frame_token`, `test_ws_rejects_silent_client` |
| 4 | Device key compared with `!=` (timing oracle). | `hmac.compare_digest`. | covered by ingest tests |
| 5 | Rate limiter keyed by full path (unbounded map) and applied one 600/min budget to device telemetry. | Coarse scope keys, bounded map, separate 1200/min per-device telemetry budget. | soak: 600 samples, 0 failures |
| 6 | Telemetry `source` accepted any string; a simulated device could masquerade as physical. | Rejects anything except `physical`/`synthetic`. | `test_invalid_source_is_rejected` |
| 7 | Out-of-order/retransmitted seq could become the "latest" measurement. | Backwards seq is stored but treated as buffered; never live. | `test_backwards_sequence_is_not_live` |
| 8 | Alarm state only changed when telemetry arrived; a silent disconnect left QUIET. | Staleness watcher (5 s) marks UNKNOWN with no new samples; ALARM survives. | `test_staleness_marks_unknown_and_keeps_alarm`, live `check_disconnect.py` |
| 9 | Policy class lookup was case-sensitive, so `Wood`/`KAYU` fell to UNKNOWN. | Labels normalised (strip+lower) before lookup. | `test_policy_aliases_wood_and_kayu_are_alarm` |
| 10 | Artifact load re-downloaded bytes after verification, so the loaded blob could differ from the checked one. | `load_pipeline` loads exactly the verified bytes from a temp file and deletes it. | `test_tampered_artifact_is_rejected`, restore test |
| 11 | Policy history was written next to the policy source, polluting the repo. | History moves to `local-data/policy_history`. | manual |
| 12 | Startup validation ran after `init_db()`, so an unreachable database failed before the safety check could speak. | Configuration is validated at import, before any connection attempt. | manual: hybrid env + dev auth exits with `unsafe configuration` |
| 13 | PostgreSQL driver missing; `postgresql://` needs psycopg3 under SQLAlchemy 2. | Added `psycopg[binary]` (kept psycopg2 for direct use). | import + engine build only; no server reached |

Not changed, deliberate: `SCENTINEL_ALLOW_DEV_AUTH` still defaults to 1 for local
development; the startup validator makes that safe by refusing hybrid configs with
it. JWT requires `exp`; `iss`/`aud` enforced when set, and hybrid should set both.

## 2. Regression results (all executed)

- firmware host tests 29/29; esp32c3 build SUCCESS, 0 warnings, RAM 12.8%, flash 24.6%
- contracts check: all checks passed
- backend: 59/59 (44 previous + 15 security/behaviour)
- frontend: 8/8, production build OK
- e2e against live server: 19/19
- extended soak: 600 samples, 0 failed, 601 WS frames, stale -> live recovery
- disconnect with active model: ALARM triggered, survived silence, device stale
- SVM evaluation: `docs/SYNTHETIC_EVAL.md`.

## 3. Synthetic evaluation (software validation only)

5 classes, 6 independent sessions each, 30 samples per session, noise 22 mV,
session gain spread 15%. Group split: 660 train / 240 test, **zero session overlap**.
Tuning: StratifiedGroupKFold(3) inside the train split only.

Macro F1 0.789, accuracy 0.886. Confusion: `dupa` (weak incense) collapses into
`normal` (14/60 recalled). That is the expected failure mode for two nearby
odours, and exactly why the number is reported instead of a clean 1.0.

These numbers validate the pipeline and its honesty. They say nothing about the
physical sensors, the chamber, or fire safety.

## 4. Git readiness

Both repos: branch `main`, zero commits, remotes configured, no upstream.
`.gitignore` covers: `.env*` (with `!.env.example`), `.venv`, `node_modules`,
`dist`, `.pio`, `*.db`, `*.sqlite*`, `*.joblib`, `*.pkl`, `*.key`, `local-data/`,
`models/`, `datasets/`, caches, `include/scentinel_secrets.h`, `references/*.pdf`.

Secret scan (source, excluding venvs/node_modules): no private keys, no JWTs, no
Postgres URLs with credentials, no service-role keys. Hits were placeholders:
`docs/HYBRID_DEPLOYMENT.md` (`<password>`), `.env.example`
(`replace-with-a-long-random-string`), and a unit-test HMAC secret.

`local-data` investigation: the directory was deleted during an earlier smoke run
and recreated by the e2e/soak scripts. Current contents are 229 rows, source
`synthetic`, kind `collection`/`monitoring`, sessions `{kayu, dupa}` - all
generated by the test scripts on this machine. No `physical` row exists, so no
user-collected data was lost, and nothing else backed that file up.

Exact commands (run manually, review `git status` first):

```
cd Scentinel-Firmware
git add -A
git commit -m "P0/P1 baseline: hardware profile v2, ADS1115 dual-ADC acquisition, diagnostics, net layer, bring-up docs"

cd ../Scentinel-Dashboard
git add -A
git commit -m "Hybrid-ready backend and dashboard: portable schema + Alembic, storage abstraction, JWT auth, virtual alarm, retention, channel inspector"
```

Push only after reviewing the commit:

```
git push -u origin main
```

## 5. Runtime commands (local)

```
cd Scentinel-Dashboard
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8010

cd frontend
npm run dev          # http://localhost:5173
```

LAN (physical device):

```
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8010
```

## 6. Remaining blockers

- No hardware measurement has been taken: ADC VDD/input ceiling, socket mapping,
  DHT11 GPIO, MQ-7 heater drive, relay purpose.
- PostgreSQL, Supabase storage, JWKS and Vercel are UNTESTED (no credentials, no
  project; nothing was created).
- Playwright UI automation still absent.
- No commit exists yet; the P0 gate is a human decision.

## 7. Next action

Flash the diagnostics build, run `i` for the I2C scan, then confirm which channel
moves when one sensor is stimulated. That single measurement turns the largest
block of `proposed` values into evidence. In parallel, run `scripts/pg_check.py`
against a throwaway Supabase database.
