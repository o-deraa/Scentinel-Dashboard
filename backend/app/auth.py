"""Authentication: Supabase JWT verification plus an explicit local dev mode.

Rules:
- LOCAL: SCENTINEL_ALLOW_DEV_AUTH=1 accepts the literal token "dev". Tests use it.
- HYBRID: SUPABASE_JWKS_URL only (asymmetric RS256/ES256); dev auth off.
- HS256 with SUPABASE_JWT_SECRET exists solely for automated tests.
- The tunnel is transport, not authentication. Public exposure requires the
  hybrid path and no dev bypass.
"""
from __future__ import annotations

import base64
import json
import time
from dataclasses import dataclass

from fastapi import Header, HTTPException

from .config import (ALLOW_DEV_AUTH, DEV_AUTH_TOKEN, JWT_AUDIENCE, JWT_ISSUER,
                     JWT_SECRET, JWKS_URL)

try:
    import jwt as pyjwt  # PyJWT
    _HAVE_PYJWT = True
except ImportError:  # pragma: no cover - only in minimal installs
    _HAVE_PYJWT = False


@dataclass
class User:
    subject: str
    email: str | None = None
    role: str = "operator"
    mode: str = "dev"  # dev | jwt


def _b64url_decode(segment: str) -> bytes:
    pad = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + pad)


def _unverified_claims(token: str) -> dict:
    """Read claims without verification. Used only for routing/errors, never for
    authorisation decisions."""
    try:
        payload = token.split(".")[1]
        return json.loads(_b64url_decode(payload))
    except Exception:  # noqa: BLE001
        return {}


_jwks_client = None


def _get_jwks_client():
    global _jwks_client
    if _jwks_client is None:
        from jwt import PyJWKClient  # noqa: PLC0415
        _jwks_client = PyJWKClient(JWKS_URL, cache_jwk_set=True, lifespan=300)
    return _jwks_client


def verify_jwt(token: str) -> dict:
    if not _HAVE_PYJWT:
        raise HTTPException(status_code=503, detail="PyJWT is not installed")
    if JWKS_URL:
        # Supabase asymmetric signing: the key is fetched from the project JWKS,
        # never shared with the server.
        try:
            signing_key = _get_jwks_client().get_signing_key_from_jwt(token)
            return pyjwt.decode(
                token, signing_key.key, algorithms=["RS256", "ES256", "EdDSA"],
                audience=JWT_AUDIENCE or None, issuer=JWT_ISSUER or None,
                options={"require": ["exp", "sub"]})
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=401, detail=f"invalid token: {exc}") from exc
    if JWT_SECRET:
        # Test-only HS256 path. validate_runtime() rejects SUPABASE_JWT_SECRET in
        # any hybrid configuration, so this can never be the production path.
        options = {"require": ["exp"]}
        kwargs = {"key": JWT_SECRET, "algorithms": ["HS256"], "options": options}
        if JWT_AUDIENCE:
            kwargs["audience"] = JWT_AUDIENCE
        if JWT_ISSUER:
            kwargs["issuer"] = JWT_ISSUER
        try:
            return pyjwt.decode(token, **kwargs)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=401, detail=f"invalid token: {exc}") from exc
    raise HTTPException(status_code=503, detail="no JWKS configured on the server")


async def current_user(authorization: str | None = Header(default=None)) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="missing bearer token")
    token = authorization.split(" ", 1)[1].strip()

    if ALLOW_DEV_AUTH and token == DEV_AUTH_TOKEN:
        return User(subject="dev-user", email="dev@local", mode="dev")

    claims = _unverified_claims(token)
    if int(claims.get("exp", 0)) < int(time.time()):
        raise HTTPException(status_code=401, detail="token expired")
    verified = verify_jwt(token)
    subject = verified.get("sub") or verified.get("user_id") or "unknown"
    role = (verified.get("app_metadata") or {}).get("role") or verified.get("role") or "operator"
    return User(subject=str(subject), email=verified.get("email"), role=str(role), mode="jwt")


def auth_mode() -> str:
    if JWKS_URL or JWT_SECRET:
        return "jwt"
    if ALLOW_DEV_AUTH:
        return "dev"
    return "disabled"
