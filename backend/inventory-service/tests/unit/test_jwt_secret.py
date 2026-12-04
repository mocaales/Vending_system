"""JWT_SECRET: prazna ali krajša od 32 bajtov ustavi zagon storitve."""

import pytest
from app.core.config import jwt_secret


@pytest.mark.parametrize("secret", ["", "kratka-skrivnost"])
def test_short_secret_stops_the_service(monkeypatch, secret):
    monkeypatch.setenv("JWT_SECRET", secret)

    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        jwt_secret()
