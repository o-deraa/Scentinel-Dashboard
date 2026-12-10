# Supabase preparation session (2026-12-10)

Work done while credentials were unavailable. Nothing was committed, pushed,
deployed, flashed or created in the cloud.

## Configuration adaptation

| Before | After |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` (legacy JWT) | `SUPABASE_SECRET_KEY` (`sb_secret_...`); legacy key rejected at startup |
| Hybrid accepted a shared `SUPABASE_JWT_SECRET` | Hybrid is JWKS-only; a shared secret is a validation error |
| Pooler 6543 assumed | Session Pooler 5432 enforced; 6543 rejected |
| No audience/issuer enforcement | `aud` and `iss` required in hybrid, checked on every token |
| `.env` never loaded | `scripts/run_backend.py` loads it (never the app, never the tests) and refuses unsafe values |
| Placeholders could boot | Values containing `PROJECT_REF`, `<`, `YOUR_`, etc. are rejected |

New validation cases are covered by tests: legacy key, shared secret in hybrid,
placeholder values, short secret key, transaction pooler, missing JWKS/aud/iss,
default device key. All 65 backend tests pass.

## Database

- New migration `b7c1d9e4f2a1_enable_rls`: enables and forces RLS on all Scentinel
  tables and revokes `anon`/`authenticated` grants, because the Data API is on.
  No policies are created; the backend connects as the Postgres role and is
  unaffected. No-op on SQLite.
- Verified: full chain applies on a fresh SQLite database (2 revisions, 10 tables).
- PostgreSQL execution remains PENDING - no credentials.

## Frontend authentication

- `supabase.ts`: client from `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY`;
  absent values keep local dev mode without a login screen.
- `auth.tsx`: session restore, auto-refresh, sign-in, sign-out, expiry message.
- `Login.tsx`: email/password, error surfaced, no registration.
- `api.ts`: token comes from the auth provider; no localStorage copy.
- `App.tsx`: protected shell, user + sign out, backend-unreachable screen,
  WS sends the token as its first frame.
- Tests: 13 frontend (5 new auth tests), 6 Playwright checks, build passes.

## Verified numbers

- firmware 29/29 host tests, esp32c3 build SUCCESS, contracts pass
- backend 65/65
- frontend 13/13, build OK
- e2e 19/19, disconnect-with-model PASS, soak 300 samples PASS
- Playwright 6/6 (dashboard, channels, datasets, profile, live, backend-down)
- `run_backend.py` with the current placeholder `.env`: refused, with the exact
  list of missing values

## Pending (needs you or the cloud)

PostgreSQL migration, RLS spot check, storage roundtrip, JWKS against the real
project, Vercel deploy, Funnel, physical hardware measurements, Playwright against
a real logged-in Supabase session (mocked in tests).
