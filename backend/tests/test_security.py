import asyncio
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from jwt import PyJWKClientConnectionError

from app.core import security


@dataclass
class FakeSigningKey:
    key: object
    algorithm_name: str = "RS256"


class FakeJWKSClient:
    def __init__(self, signing_key=None, error=None):
        self.signing_key = signing_key
        self.error = error

    def get_signing_key_from_jwt(self, token):
        if self.error:
            raise self.error
        return self.signing_key


@pytest.fixture
def signing_keys():
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    wrong_private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private, FakeSigningKey(private.public_key()), wrong_private


def make_token(private_key, **overrides):
    now = datetime.now(timezone.utc)
    claims = {
        "sub": "auth-user-123",
        "iss": "https://test-project.supabase.co/auth/v1",
        "aud": "authenticated",
        "exp": now + timedelta(minutes=5),
        "iat": now - timedelta(seconds=5),
        "role": "authenticated",
    }
    claims.update(overrides)
    return jwt.encode(claims, private_key, algorithm="RS256", headers={"kid": "test-key"})


def test_accepts_valid_supabase_jwt(monkeypatch, signing_keys):
    private, public_key, _ = signing_keys
    monkeypatch.setattr(security, "get_jwks_client", lambda: FakeJWKSClient(public_key))

    claims = asyncio.run(security.verify_supabase_token(make_token(private)))

    assert claims["sub"] == "auth-user-123"
    assert claims["role"] == "authenticated"


def test_rejects_expired_jwt(monkeypatch, signing_keys):
    private, public_key, _ = signing_keys
    monkeypatch.setattr(security, "get_jwks_client", lambda: FakeJWKSClient(public_key))
    token = make_token(private, exp=datetime.now(timezone.utc) - timedelta(seconds=5))

    with pytest.raises(HTTPException) as error:
        asyncio.run(security.verify_supabase_token(token))
    assert error.value.status_code == 401


def test_rejects_invalid_signature(monkeypatch, signing_keys):
    private, public_key, wrong_private = signing_keys
    monkeypatch.setattr(security, "get_jwks_client", lambda: FakeJWKSClient(public_key))

    with pytest.raises(HTTPException) as error:
        asyncio.run(security.verify_supabase_token(make_token(wrong_private)))
    assert error.value.status_code == 401


def test_rejects_non_user_supabase_jwt_role(monkeypatch, signing_keys):
    private, public_key, _ = signing_keys
    monkeypatch.setattr(security, "get_jwks_client", lambda: FakeJWKSClient(public_key))
    token = make_token(private, role="service_role")

    with pytest.raises(HTTPException) as error:
        asyncio.run(security.verify_supabase_token(token))
    assert error.value.status_code == 401


@pytest.mark.parametrize("required_claim", ["sub", "iss", "aud", "exp", "iat"])
def test_rejects_missing_required_claim(monkeypatch, signing_keys, required_claim):
    private, public_key, _ = signing_keys
    monkeypatch.setattr(security, "get_jwks_client", lambda: FakeJWKSClient(public_key))
    token = make_token(private)
    header = jwt.get_unverified_header(token)
    claims = jwt.decode(token, options={"verify_signature": False})
    del claims[required_claim]
    token = jwt.encode(claims, private, algorithm="RS256", headers=header)

    with pytest.raises(HTTPException) as error:
        asyncio.run(security.verify_supabase_token(token))
    assert error.value.status_code == 401


@pytest.mark.parametrize(
    "claims",
    [
        {"iss": "https://wrong.example/auth/v1"},
        {"aud": "wrong-audience"},
    ],
)
def test_rejects_invalid_issuer_or_audience(monkeypatch, signing_keys, claims):
    private, public_key, _ = signing_keys
    monkeypatch.setattr(security, "get_jwks_client", lambda: FakeJWKSClient(public_key))
    token = make_token(private, **claims)

    with pytest.raises(HTTPException) as error:
        asyncio.run(security.verify_supabase_token(token))
    assert error.value.status_code == 401


def test_jwks_network_failure_returns_service_unavailable(monkeypatch, signing_keys):
    private, _, _ = signing_keys
    monkeypatch.setattr(
        security,
        "get_jwks_client",
        lambda: FakeJWKSClient(error=PyJWKClientConnectionError("offline")),
    )

    with pytest.raises(HTTPException) as error:
        asyncio.run(security.verify_supabase_token(make_token(private)))
    assert error.value.status_code == 503
