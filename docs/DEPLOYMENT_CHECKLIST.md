# Deployment checklist (prepare only - nothing here is executed)

Order matters. Skipping ahead produces a deployment that looks alive but refuses
every request.

## Phase 1 - credentials

Collect and fill `.env` (never commit it):

- [ ] Project URL `https://<ref>.supabase.co`
- [ ] Publishable key `sb_publishable_...` (frontend only)
- [ ] Secret key `sb_secret_...` (backend only)
- [ ] Session pooler URI, port **5432**
- [ ] JWKS URL
- [ ] Audience `authenticated`, issuer `https://<ref>.supabase.co/auth/v1`
- [ ] Device key: 32+ random characters, same value in firmware secrets
- [ ] Operator account created by hand in Supabase Auth (no public sign-up)

## Phase 2 - database

- [ ] `scripts/run_backend.py` starts without configuration problems
      (it prints the list and exits if anything is missing)
- [ ] `alembic upgrade head` on a throwaway database first
- [ ] `python scripts/pg_check.py` passes there
- [ ] RLS spot check returns `relrowsecurity = true` and zero grants for
      `anon`/`authenticated`
- [ ] only then run the same upgrade against the real database, after a `pg_dump`
- [ ] `python scripts/supabase_check.py` uploads, verifies and deletes a probe

## Phase 3 - frontend (Vercel)

Project settings:

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node | 20.x |

Environment variables (Production + Preview):

```
VITE_API_BASE=https://<machine>.<tailnet>.ts.net/api/v1
VITE_WS_URL=wss://<machine>.<tailnet>.ts.net/api/v1/ws
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Do not set `VITE_DEV_TOKEN` on Vercel: the dev token is a backend backdoor and
`SCENTINEL_ALLOW_DEV_AUTH=0` disables it there anyway.

- [ ] `npm run build` locally (currently passes)
- [ ] CORS: `SCENTINEL_CORS_ORIGINS` contains the exact Vercel origin
- [ ] after deploy, the login screen appears and a wrong password shows an error
      rather than entering the dashboard

## Phase 4 - backend on Windows

```
cd Scentinel-Dashboard
.venv\Scripts\python.exe scripts\run_backend.py --host 127.0.0.1 --port 8010
```

- [ ] starts with the real `.env`
- [ ] `GET /api/v1/health` returns `auth_mode: jwt`
- [ ] an unauthenticated `GET /api/v1/devices` returns 401
- [ ] a signed-in browser session can read the same endpoint
- [ ] restart restores the active model (log line `active model ... restored`)

Keep it supervised later (Task Scheduler or NSSM). Nothing is installed now.

## Phase 5 - Tailscale Funnel

```
tailscale up
tailscale funnel --bg 8010
tailscale funnel status
```

- [ ] funnel URL is reachable from outside the tailnet
- [ ] `https://<funnel>/api/v1/health` responds
- [ ] unauthenticated API reads are still 401 through the funnel
- [ ] `wss://<funnel>/api/v1/ws` connects only after the first-frame token
- [ ] CORS origin matches exactly; a wildcard is never used

The funnel is transport, not authentication. Leaving dev auth enabled turns a
public URL into an open database.

## Phase 6 - device

- [ ] `include/scentinel_secrets.h` with SSID, LAN/funnel backend URL, device key,
      CA PEM for HTTPS
- [ ] `python tools/gen_profile.py` and `python tools/check_contracts.py`
- [ ] `pio run -e esp32c3 -t upload --upload-port COMx`
- [ ] serial `n` shows `wifi=up backend=up`, no `tls_ca_missing`
- [ ] dashboard Channel Inspector shows physical source, not synthetic

## Rollback

- frontend: redeploy the previous Vercel build
- backend: stop the process; the database keeps alarm state and models
- database: restore from the `pg_dump` taken before the upgrade
- device: reflash the previous build; the buffer is in RAM only
