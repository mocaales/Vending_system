"""Notranji žeton: vsak klic razen /health/* pošlje X-Service-Token = LOG_SERVICE_TOKEN."""

import hmac
from typing import Annotated

from fastapi import Security
from fastapi.security import APIKeyHeader

from app.core.config import log_service_token
from app.core.errors import ApiError

service_token_header = APIKeyHeader(
    name="X-Service-Token", scheme_name="ServiceToken", auto_error=False
)


def require_service_token(token: Annotated[str | None, Security(service_token_header)]) -> None:
    """Odvisnost poti: manjkajoč ali napačen žeton -> 401 (primerjava v konstantnem času)."""
    if not token or not hmac.compare_digest(token.encode(), log_service_token().encode()):
        raise ApiError(401, "UNAUTHENTICATED", "Missing or invalid service token.")
