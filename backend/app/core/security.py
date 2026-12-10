import asyncio
from functools import lru_cache
from typing import Any

import jwt
from fastapi import HTTPException, status
from jwt import PyJWKClient, PyJWKClientConnectionError, PyJWKClientError

from app.core.config import settings


ASYMMETRIC_JWT_ALGORITHMS = ("ES256", "RS256", "EdDSA")


class JWKSUnavailableError(Exception):
    """The signing-key service could not be reached temporarily."""


@lru_cache(maxsize=1)
def get_jwks_client() -> PyJWKClient:
    """Return a cached client; PyJWKClient refreshes keys when a kid is new."""
    jwks_url = f"{settings.SUPABASE_URL}/auth/v1/.well-known/jwks.json"
    return PyJWKClient(
        jwks_url,
        cache_jwk_set=True,
        lifespan=settings.JWKS_CACHE_SECONDS,
        timeout=settings.JWKS_TIMEOUT_SECONDS,
    )


def _decode_supabase_token(token: str) -> dict[str, Any]:
    try:
        signing_key = get_jwks_client().get_signing_key_from_jwt(token)
    except PyJWKClientConnectionError as exc:
        raise JWKSUnavailableError from exc
    except PyJWKClientError as exc:
        # A successfully fetched JWKS with no matching key is a bad credential.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    algorithm = signing_key.algorithm_name
    if algorithm not in ASYMMETRIC_JWT_ALGORITHMS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=[algorithm],
            audience=settings.SUPABASE_JWT_AUDIENCE,
            issuer=settings.supabase_issuer,
            options={
                "require": ["sub", "iss", "aud", "exp", "iat"],
                "verify_signature": True,
                "verify_exp": True,
                "verify_iat": True,
                "verify_iss": True,
                "verify_aud": True,
            },
        )
    except (jwt.PyJWTError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    # Supabase access tokens identify their JWT type this way. Do not use the
    # `role` claim for application authorization; roles come from Postgres.
    if not isinstance(claims.get("sub"), str) or not claims["sub"].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Only a Supabase end-user token may be forwarded to PostgREST. This is a
    # token-class guard against anon/service_role credentials, not an
    # application permission check; app roles are always loaded from Postgres.
    if claims.get("role") != "authenticated":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return claims


async def verify_supabase_token(token: str) -> dict[str, Any]:
    """Verify a Supabase JWT without blocking the async request event loop."""
    try:
        return await asyncio.to_thread(_decode_supabase_token, token)
    except JWKSUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable",
            headers={"Retry-After": "5"},
        ) from exc
