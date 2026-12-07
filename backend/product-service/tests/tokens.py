"""Testni JWT operaterja: podpisan s testno skrivnostjo, enako kot ga izda gateway."""

import time
from uuid import uuid4

import jwt

JWT_SECRET = "test-jwt-secret-with-at-least-32-bytes"
OPERATOR_ID = "3f2b8c1e-7d4a-4c9e-9b1f-0a2d3e4f5a6b"


def operator_token(sub=OPERATOR_ID, secret=JWT_SECRET, expires_in=3600, role="ADMIN"):
    now = int(time.time())
    claims = {"sub": sub, "name": "Test", "role": role, "iat": now, "exp": now + expires_in}
    if role is None:
        del claims["role"]  # žeton brez vloge
    return jwt.encode(claims, secret, algorithm="HS256")


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def changed_payload():
    """Podpis pravega žetona, payload pa od drugega operaterja."""
    header, _, signature = operator_token().split(".")
    payload = operator_token(sub=str(uuid4())).split(".")[1]
    return f"{header}.{payload}.{signature}"


def unsigned():
    """Žeton z `alg: none` (brez podpisa)."""
    now = int(time.time())
    claims = {"sub": OPERATOR_ID, "role": "ADMIN", "iat": now, "exp": now + 3600}
    return jwt.encode(claims, None, algorithm="none")


# (opis, glava Authorization, pričakovana koda) za vse zavrnjene primere iz #134
REJECTED = [
    ("brez Authorization", lambda: {}, "UNAUTHENTICATED"),
    ("potekel", lambda: bearer(operator_token(expires_in=-60)), "TOKEN_EXPIRED"),
    ("druga skrivnost", lambda: bearer(operator_token(secret="x" * 32)), "TOKEN_INVALID"),
    ("spremenjen payload", lambda: bearer(changed_payload()), "TOKEN_INVALID"),
    ("alg none", lambda: bearer(unsigned()), "TOKEN_INVALID"),
    ("drug sub", lambda: bearer(operator_token(sub=str(uuid4()))), "TOKEN_INVALID"),
    ("brez role", lambda: bearer(operator_token(role=None)), "TOKEN_INVALID"),
    ("neznan role", lambda: bearer(operator_token(role="OWNER")), "TOKEN_INVALID"),
]
