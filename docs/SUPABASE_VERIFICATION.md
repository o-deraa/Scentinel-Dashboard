# Supabase integration verification (real project)

Executed 2026-12-10 against the live Scentinel project (Singapore). Credentials
were read from `.env` without being printed or modified.

## 1. Environment validation

`validate_runtime()`: **OK** with the loaded environment.

Two deviations from the agreed infrastructure were found, both in `.env` (not
changed here, because the file is yours):

| Setting | Value in `.env` | Required | Effect |
|---|---|---|---|
| `DATABASE_URL` host | `db.<ref>.supabase.co:5432` (direct) | `aws-1-ap-southeast-1.pooler.supabase.com:5432` (session pooler) | direct host is IPv6-only; DNS failed on this machine (`getaddrinfo 11002`) |
| `SUPABASE_MODEL_BUCKET` | `scentinel-models` | actual bucket is `scentinel-model` | storage calls returned 404 "Bucket not found" |

Both were verified by overriding the values in the test process only. The
corrected connection string is:

```
postgresql://postgres.<ref>:<password>@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
```

## 2. PostgreSQL connectivity

- Direct host: **FAILED**, name does not resolve (IPv6-only endpoint, no IPv6 here).
- Session pooler: **OK**, 0.6 s, PostgreSQL 17.12 aarch64.
- Initial database state: 0 tables (fresh, safe to migrate).

## 3. Migrations

First attempt failed: the RLS migration listed `alarm_state`, the real table is
`alarm_states`. The transaction rolled back cleanly, leaving the database empty.

Fix: the migration now derives the table list from the live schema
(`sa.inspect(...).get_table_names()`) instead of a hardcoded array.

Second attempt: `upgrade head` OK, revision `c9d2e5f7a3b2`, 10 tables
(9 domain + `alembic_version`).

A third revision (`c9d2e5f7a3b2`) was added after the first RLS pass: Supabase's
default privileges still granted `TRUNCATE/REFERENCES/TRIGGER` on
`alembic_version`, and future tables would inherit grants. It revokes those and
sets `ALTER DEFAULT PRIVILEGES ... REVOKE ALL` for `anon`/`authenticated`.

## 4. RLS and permissions

- `relrowsecurity`: 9/9 domain tables
- `relforcerowsecurity`: 9/9
- grants for `anon`/`authenticated` in `public`: **0** after the third revision
  (was 6 on `alembic_version` before)

## 5. Transaction / rollback

`scripts/pg_check.py` against the pooler: **PASS** - schema applied, device and
sample inserted inside a transaction, read back, rolled back. No residue.

## 6. Storage

Bucket list: `scentinel-model` (private). Roundtrip probe:
**PASS** - upload, sha256 match, download, 23 bytes, `local_path` available,
probe deleted.

Model artifact path with a real sklearn pipeline: uploaded (`model_...joblib`,
1269 B when trained through the API), digest stored, `load_pipeline` restored and
predicted, tampered digest rejected with `TrainingError`, probe deleted.

## 7. JWKS and JWT

- `/.well-known/jwks.json`: **200**, one key, `kty: EC`, `alg: ES256`, `use: sig`.
- Garbage bearer token: **401**.
- Real operator token: obtained through an admin-generated magic link (no password
  known or changed; the account already existed). Verify endpoint returns
  `access_token` + `refresh_token`; the token worked against the API.

## 8. Hybrid runtime

`auth_mode: jwt`. Snapshot:

| Check | Result |
|---|---|
| `GET /health` | 200 |
| `GET /devices` anonymous | 401 |
| `GET /config` anonymous | 401 |
| `GET /devices` with operator JWT | 200 |
| telemetry without device key | 401 |
| telemetry with device key | 200 |
| WebSocket without token | closed by server |
| WebSocket with garbage token | closed by server |
| dataset CSV without token | 401 |

## 9. Full workflow (real database + real bucket)

`scripts/hybrid_e2e.py` - 18/19 checks pass; the single failure is cosmetic
(the training response did not expose `storage_backend`; the database row and the
bucket do, and the field was added afterwards).

- sessions `kayu` and `dupa`: created, 10 samples each, closed
- datasets: immutable hash present; CSV exports 200 with token, 401 without
- training: model created (synthetic, explicitly acknowledged), stored to
  Supabase (`storage_backend=supabase`), sha256 recorded
- activation: 200, artifact re-verified
- live inference: `ready`, label `kayu`, actuator command null
- **restart**: log `active model 1 restored`, live view still `ready` after the
  process was stopped and started again

Rows left in the project: devices `hybrid-1`, `hx-*`, sessions 3/4, one model.
These are integration-test records; nothing was deleted.

## 10. Defects found and fixed

1. RLS migration table name mismatch (`alarm_state` vs `alarm_states`) - now
   schema-derived.
2. Supabase default privileges plus `alembic_version` grants - new migration.
3. `scripts/supabase_check.py` still expected `SUPABASE_SERVICE_ROLE_KEY` - now
   `SUPABASE_SECRET_KEY`.
4. Training response hid the storage backend - field added.
5. `.env` direct host and bucket name mismatch - reported, not modified.

## 11. Still blocked

- Frontend hybrid run: `.env` has no publishable key (`VITE_SUPABASE_PUBLISHABLE_KEY`);
  the browser-side client cannot be exercised against the real project yet.
  Login/refresh/logout are covered by unit tests with a mocked client.
- Operator password is unknown, so the UI login form was not driven end to end;
  the API was verified with an admin-generated magic link token instead.
- Vercel deploy, Funnel, and the physical device remain untouched.
