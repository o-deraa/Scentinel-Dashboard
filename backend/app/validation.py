"""Contract validation for telemetry and hardware profiles. One schema, shared."""
from __future__ import annotations

import json
from pathlib import Path

from jsonschema import Draft202012Validator

from .config import CONTRACTS, PROFILE

_telemetry_schema = json.loads((CONTRACTS / "telemetry.schema.json").read_text(encoding="utf-8"))
_telemetry_validator = Draft202012Validator(_telemetry_schema)

_profile_schema = json.loads((CONTRACTS / "hardware.profile.schema.json").read_text(encoding="utf-8"))
_profile_validator = Draft202012Validator(_profile_schema)


class ValidationFailure(Exception):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors[:5]))
        self.errors = errors


def _errors(validator, payload) -> list[str]:
    return [f"{'/'.join(map(str, e.path)) or '<root>'}: {e.message}"
            for e in validator.iter_errors(payload)]


def validate_telemetry(payload: dict) -> None:
    errors = _errors(_telemetry_validator, payload)
    if errors:
        raise ValidationFailure(errors)


def validate_profile(payload: dict) -> None:
    errors = _errors(_profile_validator, payload)
    if errors:
        raise ValidationFailure(errors)


def load_profile(path: Path | None = None) -> dict:
    p = Path(path or PROFILE)
    profile = json.loads(p.read_text(encoding="utf-8"))
    validate_profile(profile)
    return profile
