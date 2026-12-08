"""Flask JWT authentication middleware using Supabase JWKS and verified user lookup."""

from functools import wraps
from typing import Any, Callable, Dict, Optional, TypeVar
import uuid

from flask import current_app, g, request
import jwt
from jwt import ExpiredSignatureError, InvalidTokenError, PyJWKClient, PyJWKClientError
import requests

from app.middleware.error_handler import (
    ServiceUnavailableException,
    UnauthorizedException,
)
from app.services.supabase_service import get_supabase_settings

F = TypeVar("F", bound=Callable[..., Any])

# Explicit algorithm allowlists (never allow 'none' or arbitrary unapproved algorithms).
ASYMMETRIC_ALGORITHMS = frozenset({"ES256", "RS256"})
LEGACY_HMAC_ALGORITHMS = frozenset({"HS256"})

_jwks_clients: Dict[str, PyJWKClient] = {}


def _get_jwks_client(supabase_url: str) -> PyJWKClient:
    jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"
    client = _jwks_clients.get(jwks_url)
    if client is None:
        client = PyJWKClient(jwks_url, cache_keys=True, lifespan=300, timeout=5)
        _jwks_clients[jwks_url] = client
    return client


def extract_bearer_token() -> Optional[str]:
    """Extract a Bearer access token from the Authorization header."""
    auth_header = request.headers.get("Authorization", "").strip()
    if not auth_header:
        return None
    parts = auth_header.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def _validate_uuid(value: str) -> str:
    try:
        parsed = uuid.UUID(str(value).strip())
        return str(parsed)
    except (ValueError, AttributeError) as exc:
        raise UnauthorizedException(
            message="Invalid authenticated subject claim",
            code="INVALID_TOKEN",
        ) from exc


def _verify_asymmetric_jwt(token: str, alg: str, supabase_url: str, audience: str) -> Dict[str, Any]:
    """Verify ES256/RS256 Supabase access token against project JWKS endpoint."""
    expected_issuer = f"{supabase_url}/auth/v1"
    try:
        jwk_client = _get_jwks_client(supabase_url)
        signing_key = jwk_client.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=[alg],
            audience=audience,
            issuer=expected_issuer,
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_nbf": True,
                "verify_iat": True,
                "verify_aud": True,
                "verify_iss": True,
                "require": ["exp", "sub", "iss", "aud"],
            },
        )
    except ExpiredSignatureError as exc:
        raise UnauthorizedException(
            message="Access token has expired",
            code="TOKEN_EXPIRED",
        ) from exc
    except InvalidTokenError as exc:
        raise UnauthorizedException(
            message="Invalid or forged access token",
            code="INVALID_TOKEN",
        ) from exc
    except PyJWKClientError as exc:
        current_app.logger.error("Failed to fetch Supabase JWKS keys (%s)", type(exc).__name__)
        raise ServiceUnavailableException(
            message="Authentication key verification is temporarily unavailable",
            code="AUTH_UNAVAILABLE",
        ) from exc

    user_id = _validate_uuid(str(claims.get("sub", "")))
    return {
        "id": user_id,
        "email": str(claims.get("email") or ""),
        "role": str(claims.get("role") or "authenticated"),
        "email_verified": bool(claims.get("email_verified", False)),
        "user_metadata": claims.get("user_metadata") or {},
        "claims": claims,
    }


def _verify_legacy_token_via_supabase_auth(
    token: str, supabase_url: str, client_key: str, expected_audience: str
) -> Dict[str, Any]:
    """Verify legacy HS256 tokens strictly through Supabase Auth user lookup."""
    try:
        response = requests.get(
            f"{supabase_url}/auth/v1/user",
            headers={
                "apikey": client_key,
                "Authorization": f"Bearer {token}",
            },
            timeout=5,
        )
    except requests.RequestException as exc:
        current_app.logger.error("Supabase user lookup failed (%s)", type(exc).__name__)
        raise ServiceUnavailableException(
            message="Authentication service is temporarily unavailable",
            code="AUTH_UNAVAILABLE",
        ) from exc

    if response.status_code in {401, 403}:
        raise UnauthorizedException(
            message="Invalid or expired access token",
            code="INVALID_TOKEN",
        )
    if response.status_code >= 500:
        raise ServiceUnavailableException(
            message="Authentication service is temporarily unavailable",
            code="AUTH_UNAVAILABLE",
        )
    if response.status_code != 200:
        raise UnauthorizedException(
            message="Unable to verify access token",
            code="INVALID_TOKEN",
        )

    user_data = response.json() or {}
    aud = str(user_data.get("aud") or "")
    if expected_audience and aud and aud != expected_audience:
        raise UnauthorizedException(
            message="Invalid token audience",
            code="INVALID_TOKEN",
        )

    user_id = _validate_uuid(str(user_data.get("id", "")))
    return {
        "id": user_id,
        "email": str(user_data.get("email") or ""),
        "role": str(user_data.get("role") or "authenticated"),
        "email_verified": bool(user_data.get("email_confirmed_at")),
        "user_metadata": user_data.get("user_metadata") or {},
        "claims": {"sub": user_id, "aud": aud or expected_audience},
    }


def verify_supabase_access_token(token: str) -> Dict[str, Any]:
    """Validate a Supabase access token using JWKS or verified user lookup."""
    enabled, supabase_url, client_key = get_supabase_settings()
    if not enabled or not supabase_url or not client_key:
        raise ServiceUnavailableException(
            message="Authentication verification is not configured",
            code="AUTH_NOT_CONFIGURED",
        )

    try:
        header = jwt.get_unverified_header(token)
    except InvalidTokenError as exc:
        raise UnauthorizedException(
            message="Malformed access token",
            code="INVALID_TOKEN",
        ) from exc

    alg = str(header.get("alg") or "").strip()
    audience = str(current_app.config.get("SUPABASE_JWT_AUDIENCE", "authenticated")).strip()

    if alg in ASYMMETRIC_ALGORITHMS:
        return _verify_asymmetric_jwt(token, alg, supabase_url, audience)
    if alg in LEGACY_HMAC_ALGORITHMS:
        return _verify_legacy_token_via_supabase_auth(
            token, supabase_url, client_key, audience
        )

    raise UnauthorizedException(
        message="Unsupported token signing algorithm",
        code="INVALID_TOKEN",
    )


def require_auth(fn: F) -> F:
    """Protect Flask routes with verified Supabase JWT authentication.

    Attaches verified user context to `flask.g.current_user`, `g.current_user_id`,
    and `g.access_token`. Never accepts user_id from request payloads as identity.
    """

    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        token = extract_bearer_token()
        if not token:
            raise UnauthorizedException(
                message="Valid Bearer authorization token is required",
                code="UNAUTHORIZED",
            )

        user_identity = verify_supabase_access_token(token)
        g.current_user = user_identity
        g.current_user_id = user_identity["id"]
        g.access_token = token
        return fn(*args, **kwargs)

    return wrapper  # type: ignore[return-value]
