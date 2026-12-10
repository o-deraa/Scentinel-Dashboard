# Supabase setup (final configuration)

Project: Scentinel. Region: Singapore. Plan: Free. Data API: enabled.
Database: Supabase PostgreSQL via **Session Pooler, port 5432**.
Storage: `scentinel-models`, private. Auth: asymmetric signing, verified through JWKS.
API keys: modern **Publishable** (frontend) and **Secret** (backend) only; no legacy
`anon` / `service_role` JWTs.

Nothing here has been executed against the cloud. The project exists; the values
do not. Every check that needs the project is marked PENDING.

## 1. Values to collect

| Value | Where | Goes into |
|---|---|---|
| Project URL `https://<ref>.supabase.co` | Settings -> API | `SUPABASE_URL` |
| Publishable key `sb_publishable_...` | Settings -> API keys | `VITE_SUPABASE_PUBLISHABLE_KEY` |
| Secret key `sb_secret_...` | Settings -> API keys | `SUPABASE_SECRET_KEY` |
| JWKS URL | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` | `SUPABASE_JWKS_URL` |
| Session pooler URI | Settings -> Database -> Connection string -> Session pooler | `DATABASE_URL` |

The session pooler host looks like `aws-1-ap-southeast-1.pooler.supabase.com:5432`.
The transaction pooler (6543) is rejected by `validate_runtime()`: the configured
mode is session pooling, and the app uses prepared statements.

Driver: `psycopg[binary]` (v3). SQLAlchemy resolves `postgresql://` to psycopg3;
`psycopg2-binary` is pinned alongside but not used by the default dialect.

## 2. Schema and RLS

```
cd Scentinel-Dashboard
.venv\Scripts\alembic.exe upgrade head
```

Two revisions:
1. `ed2a2cfb6f54` - initial schema, 9 tables + `alembic_version`.
2. `b7c1d9e4f2a1` - **enable RLS and revoke Data API access**. It sets
   `ENABLE`/`FORCE ROW LEVEL SECURITY` on every Scentinel table and revokes all
   privileges from `anon` / `authenticated` when those roles exist. No policies
   are created on purpose: with the Data API enabled, a table with no policy is
   closed, and the backend (Postgres role) is unaffected. The migration is a
   no-op on SQLite, so local development still migrates cleanly.

Verify on the real project (PENDING until credentials exist):
```
.venv\Scripts\python.exe scripts\pg_check.py
```
It refuses without a PostgreSQL URL, applies `upgrade head`, inserts a device and
a sample inside a transaction, reads them back, and rolls back.

RLS spot check (PENDING):
```
select relname, relrowsecurity, relforcerowsecurity
from pg_class where relname in ('samples','collection_sessions','models');
select grantee, privilege_type from information_schema.role_table_grants
where table_name='samples' and grantee in ('anon','authenticated');
```
Expected: `relrowsecurity` and `relforcerowsecurity` true, zero grants.

## 3. Auth (JWKS)

Authentication -> Providers: email/password enabled, public sign-up disabled (no
registration screen ships). Create the operator user by hand.

```
SUPABASE_JWKS_URL=https://<ref>.supabase.co/auth/v1/.well-known/jwks.json
SUPABASE_JWT_AUD=authenticated
SUPABASE_JWT_ISSUER=https://<ref>.supabase.co/auth/v1
SCENTINEL_ALLOW_DEV_AUTH=0
```

Backend verification: key fetched from JWKS, `RS256`/`ES256`/`EdDSA`, `exp` and
`sub` required, `aud` and `iss` enforced. A shared `SUPABASE_JWT_SECRET` is
rejected by `validate_runtime()` in any hybrid configuration.

## 4. Storage

Bucket `scentinel-models`, private. Backend writes with the secret key only.

```
SCENTINEL_STORAGE=supabase
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_MODEL_BUCKET=scentinel-models
```

Roundtrip probe (PENDING):
```
.venv\Scripts\python.exe scripts\supabase_check.py
```
Uploads a small blob, downloads it, compares sha256, checks visibility, deletes it.

Model artifact flow: `train_svm` writes through the storage abstraction; the
sha256 is persisted in `models.artifact_sha256`; `load_pipeline` checks the digest
on the exact bytes it then loads, and activation refuses a mismatched artifact.
On restart, `restore_active_model()` re-verifies before reinstating the model.

## 5. Data API

Enabled for future use; Scentinel does not call it from the browser. The
dashboard talks only to the FastAPI backend, which is why RLS denies everything
to `anon`/`authenticated`. If a later feature needs direct client reads, add a
policy for that one table and nothing else.

## 6. Environment contract

```
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
SCENTINEL_STORAGE=supabase
SCENTINEL_DATA_DIR=./local-data
SCENTINEL_MODELS_DIR=./local-data/models
SCENTINEL_DEVICE_KEY=<32+ random chars, shared with the ESP32>
SCENTINEL_ALLOW_DEV_AUTH=0
SUPABASE_JWKS_URL=https://<ref>.supabase.co/auth/v1/.well-known/jwks.json
SUPABASE_JWT_AUD=authenticated
SUPABASE_JWT_ISSUER=https://<ref>.supabase.co/auth/v1
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_MODEL_BUCKET=scentinel-models
SCENTINEL_MAX_BODY_BYTES=65536
SCENTINEL_RATE_LIMIT=600
SCENTINEL_AUTH_RATE_LIMIT=60
SCENTINEL_CORS_ORIGINS=https://<vercel-app>.vercel.app
SCENTINEL_MONITORING_RETENTION_DAYS=7
SCENTINEL_RETENTION_BUCKET_MIN=60
SCENTINEL_ALARM_POLICY=./backend/app/policies/alarm_policy.v1.json
```

Local development keeps SQLite by leaving `DATABASE_URL` unset and
`SCENTINEL_ALLOW_DEV_AUTH=1`. `.env` is read only by `scripts/run_backend.py`,
never by the application or the tests.

## 7. What startup refuses

`validate_runtime()` (and therefore `scripts/run_backend.py`) stops with a list
of problems when:
- hybrid signals are present and dev auth is on;
- JWKS is missing, or a shared JWT secret is present;
- audience or issuer is missing;
- storage is supabase without a secret key or without a PostgreSQL URL;
- a legacy `service_role` key is present, or the key is not `sb_secret_...`;
- any value still contains a placeholder;
- the transaction pooler on 6543 is configured.

Verified locally: the current `.env` (placeholders) is refused with exactly those
messages.

## 8. Status

| Item | Status |
|---|---|
| Schema + RLS migration | VERIFIED on the real project (revision c9d2e5f7a3b2, 10 tables, RLS forced 9/9) |
| JWKS verification | VERIFIED: live JWKS (ES256), real operator token accepted, garbage token 401 |
| Storage roundtrip | VERIFIED on `scentinel-model` (upload/download/sha256/delete) |
| Data API denial | VERIFIED: zero grants for anon/authenticated in public |
| Model storage + restart restore | VERIFIED: artifact in bucket, restored after restart |
| Bucket name | actual bucket is `scentinel-model`; `.env` still says `scentinel-models` |
| DB host in `.env` | direct host does not resolve here; session pooler works |
| Vercel + Funnel | not deployed |
