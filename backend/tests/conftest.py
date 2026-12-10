import os
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

_tmp = tempfile.mkdtemp(prefix="scentinel-test-")
os.environ["SCENTINEL_DATA_DIR"] = _tmp
os.environ["SCENTINEL_DB"] = f"sqlite:///{Path(_tmp, 'test.db').as_posix()}"
os.environ["SCENTINEL_MODELS_DIR"] = str(Path(_tmp, "models"))
os.environ.setdefault("SCENTINEL_DEVICE_KEY", "test-key")
# Import tests write the profile back; point them at a temp copy so the
# repository file is never mutated by a test run.
_src_profile = BACKEND.parent / "hardware.profile.example.json"
_tmp_profile = Path(_tmp, "hardware.profile.json")
_tmp_profile.write_bytes(_src_profile.read_bytes())
os.environ["SCENTINEL_PROFILE"] = str(_tmp_profile)

import pytest  # noqa: E402

from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="session")
def client():
    Base.metadata.create_all(engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def headers():
    return {"X-Device-Key": "test-key"}
