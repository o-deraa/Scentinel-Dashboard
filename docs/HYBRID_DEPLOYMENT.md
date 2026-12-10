# Hybrid deployment

Two configurations, one application. Switching is environment only.

| | LOCAL | HYBRID |
|---|---|---|
| Database | SQLite file | Supabase PostgreSQL |
| Model artifacts | local files | Supabase private bucket |
| Auth | dev token (`dev`), no external service | Supabase JWT |
| Frontend | Vite on localhost | Vercel |
| Backend | loopback or LAN | self-hosted Windows + Tailscale Funnel |
| Camera/device | simulator or LAN ESP32 | ESP32 over public HTTPS |

Nothing here has been deployed. No account was created, no tunnel started, no
bucket created.

## 1. Environment variables

Backend (`backend/.env.example` documents the same keys):

```
# LOCAL
DATABASE_URL=sqlite:///C:/path/to/local-data/scentinel.db
SCENTINEL_STORAGE=local
SCENTINEL_ALLOW_DEV_AUTH=1
SCENTINEL_DEVICE_KEY=replace-with-a-long-random-string

# HYBRID (replace, do not commit)
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres
SCENTINEL_STORAGE=supabase
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_MODEL_BUCKET=scentinel-models
SUPABASE_JWKS_URL=https://<ref>.supabase.co/auth/v1/.well-known/jwks.json
SUPABASE_JWT_AUD=authenticated
SUPABASE_JWT_ISSUER=https://<ref>.supabase.co/auth/v1
SCENTINEL_ALLOW_DEV_AUTH=0
SCENTINEL_CORS_ORIGINS=https://<vercel-app>.vercel.app
SCENTINEL_DEVICE_KEY=<rotated random key>
```

Frontend (Vercel project settings):

```
VITE_API_BASE=https://<machine>.<tailnet>.ts.net/api/v1
VITE_WS_URL=wss://<machine>.<tailnet>.ts.net/api/v1/ws
# no secrets here: the Supabase anon key is public by design, the session token
# is stored in localStorage by the auth flow
```

`VITE_DEV_TOKEN` exists only for local builds; never set it on Vercel.

## 2. Supabase

1. Create a project, region closest to you.
2. Database: Settings -> Database -> Connection string -> **Session pooler, port
   5432**. The transaction pooler (6543) is rejected by the configuration check.
3. Copy the URI into `DATABASE_URL`. Keep `?sslmode=require`.
4. Storage: create bucket `scentinel-models`, **private**, no public policy.
5. Auth: enable email/password, disable public sign-up, and use the JWKS URL
   (Settings -> API). Asymmetric keys only; no shared JWT secret.
6. Nothing is exposed to the browser except the publishable key. The secret key
   never leaves the backend.

Migration on the database:

```
cd Scentinel-Dashboard
.venv\Scripts\alembic.exe upgrade head
```

Verify:

```
.venv\Scripts\python.exe scripts\pg_check.py
```

`pg_check.py` refuses to run without a PostgreSQL URL, runs `alembic upgrade
head`, inserts a device + sample, and rolls back. **PostgreSQL compatibility is
PENDING until that command is run against a real instance.**

## 3. Vercel frontend

```
cd frontend
npm ci
npm run build          # dist/
```

Import the repo in Vercel, root directory `frontend`, framework Vite, add the two
`VITE_*` variables. No server-side code, so no additional secrets.

The backend must allow the Vercel origin in `SCENTINEL_CORS_ORIGINS`; the list is
exact, never `*`.

## 4. Self-hosted backend on Windows

```
cd Scentinel-Dashboard\backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8010
```

LAN devices need `--host 0.0.0.0` plus the firewall rule from `docs/LAN_SETUP.md`.
Keep the process supervised (Task Scheduler or NSSM) once it is actually used:
restarting is safe because an active model is re-verified and restored on boot,
and the alarm state lives in the database.

Order of operations when the host reboots: database reachable -> uvicorn starts ->
startup restores the active model -> devices reconnect into the buffer they kept.

## 5. Tailscale Funnel

```
tailscale up
tailscale funnel --bg 8010
tailscale funnel status
```

Funnel gives `https://<machine>.<tailnet>.ts.net` with a public certificate. The
tunnel is transport, **not authentication**: with `SCENTINEL_ALLOW_DEV_AUTH=0`
and a JWT secret configured, every protected route needs a valid token, and the
websocket needs `?token=`.

Do not start the funnel until the auth tests pass:

```
cd backend && ..\.venv\Scripts\python.exe -m pytest -q tests/test_hybrid.py -k "jwt or ws or auth"
```

## 6. ESP32 over HTTPS

`include/scentinel_secrets.h` (gitignored):

```
#define SCENTINEL_BACKEND_URL "https://<machine>.<tailnet>.ts.net"
#define SCENTINEL_TLS_CA_PEM "-----BEGIN CERTIFICATE-----\n...ISRG Root X1...\n-----END CERTIFICATE-----\n"
```

The firmware refuses to send when the URL is https and the CA is still the
placeholder. `setInsecure()` is never called; a TLS failure surfaces as
`network_error` with `detail=tls_ca_missing` or a TLS error in the serial log.

## 7. Backup and restore

PostgreSQL: `pg_dump --no-owner --format=custom "$DATABASE_URL" > scentinel.dump`.
Restore: `pg_restore --clean --if-exists -d "$DATABASE_URL" scentinel.dump`.
Artifacts: copy the bucket, or export it with the Supabase CLI.

Local SQLite: copy `local-data/scentinel.db` and `local-data/models/` together.
They are the database and artifact store, respectively; one without the other
leaves models that cannot be loaded (and the startup check will refuse them).

## 8. What is verified and what is not

| Item | Status |
|---|---|
| SQLite schema + Alembic migration | verified locally (fresh DB, 10 tables) |
| DATABASE_URL switching | verified by config and tests, PostgreSQL run pending |
| Model artifact checksum + restore | verified (tests) |
| Local storage backend | verified (tests) |
| Supabase storage backend | implemented, UNTESTED (no credentials, no bucket) |
| Supabase JWT HS256 | verified with a signed test token |
| Supabase JWKS | implemented, UNTESTED (no project) |
| Vercel build | frontend builds; deployment not performed |
| Tailscale Funnel | documented only, not started |
| ESP32 HTTPS | compiles with a CA; no device to verify against |


## 9. Authentication flow (current)

- Frontend: Supabase Auth (`VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY`),
  email/password, session persisted and auto-refreshed by supabase-js.
- Requests: `Authorization: Bearer <access_token>` on every API call.
- WebSocket: the token is the first frame, never the query string.
- Backend: JWT verified against the project JWKS, with `aud`, `iss`, `exp` and
  `sub` enforced.
- Expired session: the client emits SIGNED_OUT and the UI explains it instead of
  silently showing an empty dashboard.
- Local development without Supabase variables keeps the dev token and no login
  screen, which is what the automated tests exercise.
