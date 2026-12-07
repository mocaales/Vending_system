"""Glave, s katerimi v testih kličejo gateway (v imenu operaterja) in druge storitve."""

from tests.tokens import OPERATOR_ID, bearer, operator_token

GATEWAY = {"X-Service-Token": "gateway-token", "X-Operator-Id": OPERATOR_ID}
OPERATOR = GATEWAY | bearer(operator_token())  # gateway posreduje tudi JWT operaterja (ADMIN)
VIEWER = GATEWAY | bearer(operator_token(role="VIEWER"))  # operater, ki sme samo brati
FRONTEND_API = {"X-Service-Token": "gateway-token"}
SALES = {"X-Service-Token": "sales-token"}
INVENTORY = {"X-Service-Token": "inventory-token"}
MONITORING = {"X-Service-Token": "monitoring-token"}

# Žetoni, ki jih testna aplikacija pozna (spremenljivka okolja -> vrednost).
SERVICE_TOKENS = {
    "GATEWAY_SERVICE_TOKEN": "gateway-token",
    "SALES_SERVICE_TOKEN": "sales-token",
    "INVENTORY_SERVICE_TOKEN": "inventory-token",
    "MONITORING_SERVICE_TOKEN": "monitoring-token",
}
