# Funnel readiness review (2026-12-10)

Question: is the backend safe to expose through Tailscale Funnel?

Verdict: **yes, with one required configuration change** - the Vercel origin must
be added to CORS before the browser dashboard is used through the funnel. Nothing
else in the current state is unsafe. The funnel itself was not started.

## What was verified on the running instance

| Area | Evidence |
|---|---|
| Dev auth bypass | `SCENTINEL_ALLOW_DEV_AUTH=0`, `auth_mode: jwt` in `/health` |
| JWT | JWKS ES256 fetched live; real operator token accepted; garbage token 401; `exp`/`sub` required, `aud`/`iss` enforced |
| Anonymous reads | `/devices`, `/config`, `/datasets`, `/models` all 401 |
| Docs exposure | `/docs`, `/openapi.json`, `/redoc` 401 without a token |
| WebSocket | connection without token closed by server; garbage token closed; token arrives in the first frame, never the query string |
| Device ingest | wrong/missing key 401; configured key accepted; constant-time compare |
| Rate limits | 600/min general, 60/min authenticated, 1200/min per device, 64 KB body cap |
| CORS | `http://localhost:5173` returns the ACAO header; `https://evil.example` and a random Vercel-like origin get none |
| RLS | 9/9 tables `ENABLE` + `FORCE`, zero grants for `anon`/`authenticated` |
| Storage | private bucket roundtrip (upload/download/sha256/delete) PASS |
| Model integrity | activation re-verifies the sha256 from the bucket; mismatch refused |
| Inference | fresh sample with an active model -> `ready`, label `kayu`, decision `ALARM`, actuator null |
| Bind address | `127.0.0.1:8010` via `scripts/run_backend.py`, no `--reload` |

## Required before going public

1. `SCENTINEL_CORS_ORIGINS` must include the exact Vercel origin. Right now it is
   localhost only, so a browser served from Vercel cannot call the API. That is
   fail-closed, but it means the dashboard will not work through the funnel.
2. `VITE_API_BASE=https://scentinel-server.tail3f3db4.ts.net/api/v1` and
   `VITE_WS_URL=wss://scentinel-server.tail3f3db4.ts.net/api/v1/ws` for the Vercel
   build.
3. Confirm `SUPABASE_JWT_ISSUER` matches the project auth issuer; a mismatch
   rejects every real login.

## Residual risks that remain acceptable

- Device key brute force is rate limited and the configured key is long; still,
  rotate it if the firmware image ever leaks.
- `/health` is unauthenticated by design and exposes only version, stale window
  and auth mode.
- The retention endpoint deletes monitoring rows, never research rows; it is
  authenticated and dry-run by default.
- Tailscale Funnel terminates TLS; the backend itself speaks plain HTTP on the
  loopback. Anyone with the tailnet name can reach port 8010, so auth is what
  protects it - which is exactly why the dev bypass must stay off.

## Do not do

- Do not run `tailscale funnel --bg 8010` before the CORS origin is added and the
  Vercel build points at the funnel URL.
- Do not set `VITE_DEV_TOKEN` in the Vercel environment.
- Do not expose the SQLite-backed local instance; the funnel must point at the
  hybrid process.
