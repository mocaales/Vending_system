"""Preverjanje klicatelja z notranjim žetonom (X-Service-Token) in operaterja z JWT.

Klicatelja prepoznamo po žetonu. Operaterja prepoznamo samo, kadar pride zahteva od gatewaya
(njegov žeton) z veljavnim UUID v X-Operator-Id. Gatewayu ne zaupamo na besedo: storitev tudi
sama preveri JWT v glavi Authorization, njegov `sub` pa se mora ujemati z X-Operator-Id.
Vloga iz JWT: ADMIN sme vse, VIEWER samo GET.
"""

import hmac
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Request, Security
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import jwt_secret, service_tokens
from app.core.errors import ApiError

service_token_header = APIKeyHeader(
    name="X-Service-Token", scheme_name="ServiceToken", auto_error=False
)
operator_id_header = APIKeyHeader(name="X-Operator-Id", scheme_name="OperatorId", auto_error=False)
bearer = HTTPBearer(scheme_name="BearerAuth", bearerFormat="JWT", auto_error=False)
ROLES = ("ADMIN", "VIEWER")


@dataclass
class Caller:
    name: str  # npr. "gateway", "sales", "inventory"
    operator_id: UUID | None = None  # nastavljen samo za operaterja


def allowed_callers(*callers: str, operator: bool = False):
    """Odvisnost poti, npr. Depends(allowed_callers("sales", operator=True)).

    401 UNAUTHENTICATED: žetona ni ali ni znan (ali napačen X-Operator-Id, ali ni JWT).
    401 TOKEN_EXPIRED / TOKEN_INVALID: JWT operaterja je potekel ali ni veljaven.
    403 ROLE_FORBIDDEN: operater z vlogo VIEWER uporabi metodo, ki ni GET.
    403 CALLER_NOT_ALLOWED: klicatelj ni na seznamu dovoljenih za to pot.
    """

    def check(
        request: Request,
        token: Annotated[str | None, Security(service_token_header)],
        operator_id: Annotated[str | None, Security(operator_id_header)],
        credentials: Annotated[HTTPAuthorizationCredentials | None, Security(bearer)],
    ) -> Caller:
        caller = identify_caller(token)
        if caller is None:
            raise ApiError(401, "UNAUTHENTICATED", "Missing or invalid service token.")

        if caller == "gateway" and operator_id and operator_id.strip():
            try:
                operator_uuid = UUID(operator_id)
            except ValueError:
                raise ApiError(401, "UNAUTHENTICATED", "Invalid operator identity.") from None
            role = verify_operator_token(credentials, operator_uuid)
            if role == "VIEWER" and request.method != "GET":
                raise ApiError(403, "ROLE_FORBIDDEN", "Role is not allowed to change data.")
            if operator:
                return Caller(name="gateway", operator_id=operator_uuid)

        if caller not in callers:
            raise ApiError(403, "CALLER_NOT_ALLOWED", "Caller is not allowed to use this route.")
        return Caller(name=caller)

    return check


def verify_operator_token(
    credentials: HTTPAuthorizationCredentials | None, operator_uuid: UUID
) -> str:
    """JWT mora biti podpisan s HS256 in JWT_SECRET, ne sme biti potekel, `sub` = operater.

    Vrne vlogo operaterja (ADMIN ali VIEWER).
    """
    if credentials is None:
        raise ApiError(401, "UNAUTHENTICATED", "Missing bearer token.")
    try:
        claims = jwt.decode(
            credentials.credentials,
            jwt_secret(),
            algorithms=["HS256"],  # samo HS256, zato tudi "alg: none" ni veljaven
            options={"require": ["exp", "iat", "sub", "role"]},
        )
        subject = UUID(claims["sub"])
    except jwt.ExpiredSignatureError:
        raise ApiError(401, "TOKEN_EXPIRED", "Token expired.") from None
    except (jwt.InvalidTokenError, ValueError):
        raise ApiError(401, "TOKEN_INVALID", "Invalid token.") from None
    if subject != operator_uuid or claims["role"] not in ROLES:
        raise ApiError(401, "TOKEN_INVALID", "Invalid token.")
    return claims["role"]


def identify_caller(token: str | None) -> str | None:
    """Vrne ime klicatelja, čigar žeton se ujema, sicer None (primerjava v konstantnem času)."""
    if not token:
        return None
    for caller, known_token in service_tokens().items():
        if hmac.compare_digest(token.encode(), known_token.encode()):
            return caller
    return None
