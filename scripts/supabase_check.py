"""Supabase storage roundtrip. Refuses to pretend without credentials.

Requires SCENTINEL_STORAGE=supabase, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
and SUPABASE_MODEL_BUCKET. Uploads a small blob, downloads it, compares sha256,
and removes it again.

  python scripts/supabase_check.py
"""
from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

REQUIRED = ("SCENTINEL_STORAGE", "SUPABASE_URL", "SUPABASE_SECRET_KEY")


def main() -> int:
    missing = [k for k in REQUIRED if not os.environ.get(k)]
    if missing:
        print(f"SKIP: missing {missing}. Supabase storage stays UNTESTED.")
        return 2
    if os.environ["SCENTINEL_STORAGE"].lower() != "supabase":
        print("SKIP: SCENTINEL_STORAGE is not 'supabase'.")
        return 2

    from app.storage import SupabaseStore, sha256

    store = SupabaseStore(os.environ["SUPABASE_URL"],
                          os.environ["SUPABASE_SECRET_KEY"],
                          os.environ.get("SUPABASE_MODEL_BUCKET", "scentinel-models"))
    key = f"probe_{uuid.uuid4().hex[:8]}.bin"
    payload = b"scentinel-storage-probe"

    print(f"bucket={store.bucket} key={key}")
    digest = store.put(key, payload)
    print(f"uploaded sha256={digest}")
    if digest != sha256(payload):
        print("FAIL: upload returned a different digest")
        return 1
    if not store.exists(key):
        print("FAIL: object not visible after upload")
        return 1

    back = store.get(key)
    print(f"downloaded {len(back)} bytes")
    if sha256(back) != digest:
        print("FAIL: downloaded bytes do not match the checksum")
        return 1

    # restoration path: a model load needs a local file; SupabaseStore must
    # provide one or the loader must be told it cannot
    local = store.local_path(key)
    print(f"local_path={'available' if local else 'not available'}")

    store.delete(key)
    print("PASS: upload/download/checksum verified, probe deleted")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
