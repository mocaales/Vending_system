"""Ključ pošiljatelja: POST /heartbeats pošlje X-Heartbeat-Key = HEARTBEAT_API_KEY."""

import hmac
from typing import Annotated

from fastapi import Security
from fastapi.security import APIKeyHeader

from app.core.config import heartbeat_api_key
from app.core.errors import ApiError

heartbeat_key_header = APIKeyHeader(
    name="X-Heartbeat-Key",
    scheme_name="HeartbeatKey",
    description="Shared key of the three monitors (HEARTBEAT_API_KEY).",
    auto_error=False,
)


def require_heartbeat_key(key: Annotated[str | None, Security(heartbeat_key_header)]) -> None:
    """Odvisnost poti: manjkajoč ali napačen ključ -> 401 (primerjava v konstantnem času)."""
    if not key or not hmac.compare_digest(key.encode(), heartbeat_api_key().encode()):
        raise ApiError(401, "UNAUTHENTICATED", "Missing or invalid heartbeat key.")
