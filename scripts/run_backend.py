"""Backend launcher: loads .env explicitly, then starts uvicorn.

The app itself never reads .env, so tests and CI cannot be contaminated by a
developer's hybrid configuration. This script is the only place the file is
read, and it does not override variables already present in the shell.

  python scripts/run_backend.py                # local default (sqlite)
  python scripts/run_backend.py --host 0.0.0.0 # LAN device access
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / ".env"


def load_env(path: Path) -> list[str]:
    """Minimal .env parser: KEY=VALUE, # comments, no override of real env."""
    if not path.is_file():
        return []
    loaded = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value
            loaded.append(key)
    return loaded


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8010)
    ap.add_argument("--reload", action="store_true")
    args = ap.parse_args()

    loaded = load_env(ENV_FILE)
    print(f"[env] loaded {len(loaded)} keys from {ENV_FILE.name}" if loaded
          else "[env] no .env applied; using the current environment")

    sys.path.insert(0, str(ROOT / "backend"))
    from app.config import validate_runtime  # noqa: PLC0415

    problems = validate_runtime(dict(os.environ))
    if problems:
        print("[env] configuration problems:", file=sys.stderr)
        for p in problems:
            print("  -", p, file=sys.stderr)
        print("[env] refusing to start; fix .env or unset the hybrid variables",
              file=sys.stderr)
        return 2

    import uvicorn  # noqa: PLC0415
    uvicorn.run("app.main:app", app_dir=str(ROOT / "backend"), host=args.host,
                port=args.port, reload=args.reload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
