"""Model artifact storage abstraction.

LOCAL: files under SCENTINEL_MODELS_DIR.
HYBRID: Supabase private bucket (service role key stays server-side).

Only artifacts produced by this application are loaded, and every load verifies a
sha256 checksum before joblib touches the bytes.
"""
from __future__ import annotations

import hashlib
import tempfile
from pathlib import Path
from typing import Protocol

from .config import MODELS_DIR, STORAGE_BACKEND, SUPABASE_BUCKET, SUPABASE_SECRET_KEY, SUPABASE_URL


class ArtifactStore(Protocol):
    backend: str

    def put(self, key: str, data: bytes) -> str: ...
    def get(self, key: str) -> bytes: ...
    def exists(self, key: str) -> bool: ...
    def local_path(self, key: str) -> Path | None: ...
    def delete(self, key: str) -> None: ...


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class LocalStore:
    backend = "local"

    def __init__(self, root: Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if self.root.resolve() not in path.parents and path != self.root.resolve():
            raise ValueError("key escapes the storage root")
        return path

    def put(self, key: str, data: bytes) -> str:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return sha256(data)

    def get(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()

    def local_path(self, key: str) -> Path | None:
        return self._path(key)

    def delete(self, key: str) -> None:
        p = self._path(key)
        if p.is_file():
            p.unlink()


class SupabaseStore:
    """Private bucket. Requires supabase-py and a service role key.

    Not exercised in local development and marked UNTESTED until credentials and
    a real bucket exist.
    """

    backend = "supabase"

    def __init__(self, url: str, service_key: str, bucket: str):
        # service_key is the modern secret key (sb_secret_...); it never leaves
        # the server process.
        if not url or not service_key:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY are required")
        try:
            from supabase import create_client  # noqa: PLC0415 - optional dependency
        except ImportError as exc:  # pragma: no cover
            raise RuntimeError("supabase package is not installed") from exc
        self._client = create_client(url, service_key)
        self.bucket = bucket

    def put(self, key: str, data: bytes) -> str:
        self._client.storage.from_(self.bucket).upload(
            path=key, file=data, file_options={"content-type": "application/octet-stream",
                                               "upsert": "true"})
        return sha256(data)

    def get(self, key: str) -> bytes:
        return self._client.storage.from_(self.bucket).download(key)

    def exists(self, key: str) -> bool:
        try:
            self._client.storage.from_(self.bucket).download(key)
            return True
        except Exception:  # noqa: BLE001 - any failure means "not retrievable"
            return False

    def local_path(self, key: str) -> Path | None:
        # joblib needs a file handle; hand back a temp copy, caller cleans up
        data = self.get(key)
        tmp = Path(tempfile.mkstemp(prefix="scentinel-model-", suffix=".joblib")[1])
        tmp.write_bytes(data)
        return tmp

    def delete(self, key: str) -> None:
        self._client.storage.from_(self.bucket).remove([key])


def get_store() -> ArtifactStore:
    if STORAGE_BACKEND == "supabase":
        return SupabaseStore(SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_BUCKET)
    return LocalStore(MODELS_DIR)
