"""Demo scenariji (docs/02 Demonstracija, issue #44): prodaja in zaloga, monitoring, varnost.

Scenariji:
  refill                  avtomat, izdelek, polnitev -> premik REFILL
  repeated-sale           ponovljena prodaja -> ena prodaja, en premik SALE
  inventory-down          Inventory ustavljen -> prodaja PENDING, po zagonu APPLIED (ustavi zaboj.)
  archive-reconciliation  arhiviranje z neusklajeno prodajo -> 409, po RESOLVED 204
  temperature             dve visoki meritvi -> alarm TEMPERATURE_HIGH in e-posta v Mailpit
  offline                 ni meritev -> alarm OFFLINE, nova meritev ga samodejno razresi
  smtp-outage             Mailpit ustavljen -> obvestilo PENDING, po zagonu SENT (ustavi zaboj.)
  foreign-key             ključ avtomata A na avtomatu B -> 403 MACHINE_KEY_MISMATCH
  retire-with-stock       umik avtomata z zalogo -> 409, po praznjenju 204
  redeploy                ponovni zagon sales-service med klici prek gatewaya (ponovno ustvari)
  jwt                     popačen in potekel JWT -> 401; neposreden klic brez JWT -> 401
  logging                 prodaja z znanim X-Trace-Id -> zapisi storitev z istim correlation ID
  rabbit-down             RabbitMQ ustavljen -> prodaja in meritev uspeta, po zagonu spet zapisi
                          v vrsti (ustavi zaboj.)
  heartbeat               product-service ustavljen -> monitorji ga pokažejo DOWN, po zagonu UP
                          (ustavi zaboj.)

Uporaba (iz korena repozitorija, sklad teče):
    set -a; . ./.env; set +a
    python backend/demo_scenarios.py                  # varni scenariji po vrsti
    python backend/demo_scenarios.py inventory-down   # samo izbrani
    python backend/demo_scenarios.py --all            # vsi, tudi zaustavljanje zabojnikov
    python backend/demo_scenarios.py --help

Brez imen se poženejo samo scenariji, ki ne posegajo v zabojnike. Scenariji, ki zabojnik
ustavijo ali ponovno ustvarijo (inventory-down, smtp-outage, redeploy), ga vedno povrnejo
(`docker compose`), vendar jih je treba navesti po imenu ali z --all.
Dnevniki (logging, rabbit-down): RABBITMQ_ADMIN_USER, RABBITMQ_ADMIN_PASSWORD,
RABBITMQ_MANAGEMENT_URL (privzeto http://127.0.0.1:15672) in LOG_SERVICE_TOKEN. Log-service je
na gostitelju vedno http://127.0.0.1:8090 (LOG_SERVICE_URL v .env je naslov za gateway v
omrežju Compose). Brez dosegljivega log-service scenarij logging prebere vrsto vending.logs.q
prek RabbitMQ API.
Heartbeat: HEARTBEAT_URL_ALES, HEARTBEAT_URL_NEJC, HEARTBEAT_URL_DARKO (nenastavljen monitor se
preskoči); ključ ni potreben, ker scenarij monitorje samo bere.
`docker compose` teče v COMPOSE_DIR (privzeto koren repozitorija) z neobvezno COMPOSE_ENV_FILE;
projekt izbere COMPOSE_PROJECT_NAME.
Okolje: BOOTSTRAP_OPERATOR_EMAIL, BOOTSTRAP_OPERATOR_PASSWORD, GATEWAY_URL (privzeto
http://localhost:8080), MAILPIT_URL (privzeto http://localhost:8025); scenarij jwt še JWT_SECRET.
Vrne 0, ko vsi izbrani scenariji uspejo, sicer 1.
"""

import base64
import hashlib
import hmac
import json
import os
import subprocess
import sys
import threading
import time
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import httpx

from smoke_test import (
    SmokeError,
    create_machine,
    create_product,
    expect,
    login,
    sale_event,
    sale_movements,
    sell,
    wait_until,
)

REPOSITORY = Path(__file__).parents[1]  # docker compose najde docker-compose.yml v korenu
RECOVERY_SECONDS = 120  # Sales ponavlja zmanjšanje z naraščajočim zamikom (5 s, 10 s, 20 s ...)
MAILPIT_URL = os.environ.get("MAILPIT_URL", "http://localhost:8025").rstrip("/")
LOG_QUEUE = "vending.logs.q"
SALE_LOG_SERVICES = ("gateway", "sales-service", "inventory-service")  # veriga prodaje
JAVA_SERVICES = ("machine-service", "monitoring-service", "sales-service")
PEEK_LIMIT = 1000  # RabbitMQ management API zavrne večje count
ATTEMPTS = 5  # poskusi, da Inventory ustavimo pred outboxom Sales (ta pregleda vsako sekundo)
MONITORS = ("ales", "nejc", "darko")  # HEARTBEAT_URL_ALES, _NEJC, _DARKO
MONITORED = (  # pričakovane storitve v vsakem monitorju (docs/03 §13.3)
    "gateway",
    "inventory-service",
    "log-service",
    "machine-service",
    "monitoring-service",
    "product-service",
    "sales-service",
)
STOPPED = "product-service"
WAKE_SECONDS = 180  # brezplačen monitor se po 15 minutah brez prometa uspava
MONITOR_WAIT_SECONDS = 150  # prag DOWN je 90 s, storitve javljajo vsakih 30 s


def say(text: str) -> None:
    print(f"  {text}")


def check(condition: bool, message: str) -> None:
    if not condition:
        raise SmokeError(message)


def compose(*args: str) -> subprocess.CompletedProcess[str]:
    env_file = os.environ.get("COMPOSE_ENV_FILE")
    base = ["docker", "compose", *(["--env-file", env_file] if env_file else [])]
    return subprocess.run(
        [*base, *args],
        cwd=os.environ.get("COMPOSE_DIR", REPOSITORY),
        check=True,
        capture_output=True,
        text=True,
        timeout=300,
    )


def poll(fn: Callable[[], object], timeout: float, every: float = 2.0) -> object:
    """Ponavlja `fn`, dokler ne vrne resnične vrednosti; po izteku vrne None."""
    deadline = time.monotonic() + timeout
    while True:
        result = fn()
        if result:
            return result
        if time.monotonic() > deadline:
            return None
        time.sleep(every)


def measure(
    http: httpx.Client, key: str, machine_id: str, temp: str, door: str = "CLOSED"
) -> httpx.Response:
    body = {
        "measurementId": str(uuid4()),
        "machineId": machine_id,
        "observedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "temperatureC": temp,
        "doorState": door,
    }
    return http.post("/api/v1/device/measurements", json=body, headers={"X-Machine-Key": key})


def send_measurement(http: httpx.Client, key: str, machine_id: str, temp: str) -> None:
    response = measure(http, key, machine_id, temp)
    check(response.status_code in (200, 201), f"measurement: {response.status_code}")


def alarm(http: httpx.Client, machine_id: str, kind: str) -> dict | None:
    params = {"machineId": machine_id, "type": kind}
    items = expect(http.get("/api/v1/alerts", params=params), 200)["items"]
    return items[0] if items else None


def mail_subject(name: str) -> str | None:
    response = httpx.get(f"{MAILPIT_URL}/api/v1/search", params={"query": name}, timeout=10.0)
    response.raise_for_status()
    for message in response.json().get("messages") or []:
        if name in message.get("Subject", ""):
            return message["Subject"]
    return None


def retire(http: httpx.Client, machine_id: str) -> None:
    """Pospravi za scenarijem; napake se ne prijavijo (avtomat je lahko že umaknjen)."""
    try:
        http.delete(f"/api/v1/machines/{machine_id}")
    except httpx.HTTPError:
        pass


def refill_body(machine_id: str, product_id: str, quantity: int) -> dict:
    return {
        "refillId": str(uuid4()),
        "machineId": machine_id,
        "slot": "A1",
        "productId": product_id,
        "batchCode": "DEMO",
        "expiryDate": str(date.today() + timedelta(days=14)),
        "quantity": quantity,
    }


def prepare(http: httpx.Client, quantity: int) -> tuple[str, str, dict]:
    """Nov avtomat s predalom A1 in nov izdelek; predal napolni s `quantity` kosi."""
    name = f"Demo {uuid4().hex[:6]}"
    machine_id, key = create_machine(http, name)
    product = create_product(http, name)
    body = refill_body(machine_id, product["id"], quantity)
    expect(http.post("/api/v1/inventory/refill", json=body), 201)
    say(f"avtomat in izdelek '{name}', predal A1 napolnjen, kolicina {quantity}")
    return machine_id, key, product


def sale(http: httpx.Client, sale_id: str) -> dict:
    return expect(http.get(f"/api/v1/sales/{sale_id}"), 200)


def sale_state(http: httpx.Client, sale_id: str) -> str:
    return sale(http, sale_id)["inventory"]["state"]


def quantity(http: httpx.Client, machine_id: str) -> int:
    return expect(http.get(f"/api/v1/inventory/{machine_id}/A1"), 200)["quantity"]


# --- scenariji ---------------------------------------------------------------------------


def refill(http: httpx.Client) -> None:
    """Avtomat, izdelek, polnitev: premik REFILL; ista polnitev se ne podvoji."""
    name = f"Demo {uuid4().hex[:6]}"
    machine_id, _ = create_machine(http, name)
    product = create_product(http, name)
    say(f"avtomat in izdelek '{name}'")

    body = refill_body(machine_id, product["id"], 5)
    slot = expect(http.post("/api/v1/inventory/refill", json=body), 201)
    say(f"POST /inventory/refill (5 kosov) -> 201, zaloga {slot['quantity']}")
    slot = expect(http.post("/api/v1/inventory/refill", json=body), 200)
    say(f"ista polnitev (isti refillId) -> 200, zaloga ostane {slot['quantity']}")

    params = {"machineId": machine_id, "type": "REFILL"}
    movements = expect(http.get("/api/v1/inventory/movements", params=params), 200)["items"]
    check(len(movements) == 1, f"REFILL movements: expected 1, got {len(movements)}")
    m = movements[0]
    say(f"premik REFILL: predal {m['slot']}, kolicina {m['quantity']}, serija {m['batchCode']}")


def repeated_sale(http: httpx.Client) -> None:
    """Ponovljena prodaja z istim saleId: ena prodaja, en premik SALE."""
    machine_id, key, product = prepare(http, 5)
    event = sale_event(machine_id, product, quantity=1)

    sell(http, key, event)
    say("prodaja -> 201")
    sell(http, key, event, status=200)
    say("ista prodaja (isti saleId) -> 200")
    changed = dict(event, quantity=2)
    headers = {"X-Machine-Key": key}
    response = http.post("/api/v1/device/sales", json=changed, headers=headers)
    expect(response, 409, "SALE_ID_CONFLICT")
    say("isti saleId z drugo vsebino -> 409 SALE_ID_CONFLICT")

    wait_until(lambda: sale_state(http, event["saleId"]) == "APPLIED", "APPLIED")
    time.sleep(3)  # outbox bi imel čas poslati še enkrat
    sales = expect(http.get("/api/v1/sales", params={"machineId": machine_id}), 200)["total"]
    movements = len(sale_movements(http, machine_id))
    check(sales == 1 and movements == 1, f"expected 1 sale and 1 SALE, got {sales} and {movements}")
    say(f"prodaj: {sales}, premikov SALE: {movements}, zaloga {quantity(http, machine_id)}")


def inventory_down(http: httpx.Client) -> None:
    """Inventory ustavljen po sprejemu prodaje: PENDING, po ponovnem zagonu APPLIED."""
    machine_id, key, product = prepare(http, 10)
    try:
        # Sales ob sprejemu preveri predal v Inventory, zato ga ustavimo šele po 201. Če je
        # outbox hitrejši od ustavitve (prodaja že APPLIED), Inventory zaženemo in ponovimo.
        for _ in range(ATTEMPTS):
            event = sale_event(machine_id, product, quantity=1)
            sell(http, key, event)
            compose("stop", "-t", "0", "inventory-service")
            if sale_state(http, event["saleId"]) == "PENDING":
                break
            say("outbox je bil hitrejsi od ustavitve (APPLIED), poskusim znova")
            compose("up", "-d", "--wait", "inventory-service")
        else:
            raise SmokeError(f"sale was APPLIED before Inventory stopped, {ATTEMPTS} times")
        say("prodaja -> 201, nato docker compose stop inventory-service")
        say("stanje prodaje: PENDING")

        other = sale_event(machine_id, product, quantity=1)
        expect(http.post("/api/v1/device/sales", json=other, headers={"X-Machine-Key": key}), 503)
        say("nova prodaja med izpadom -> 503, nic se ne shrani (simulator ponovi)")
        time.sleep(5)
        check(sale_state(http, event["saleId"]) == "PENDING", "sale left PENDING while down")
        say("po 5 s se vedno PENDING, Sales ponavlja zmanjsanje")
    finally:
        compose("up", "-d", "--wait", "inventory-service")
    say("docker compose up -d --wait inventory-service")

    started = time.monotonic()
    wait_until(lambda: sale_state(http, event["saleId"]) == "APPLIED", "APPLIED", RECOVERY_SECONDS)
    seconds = time.monotonic() - started
    movements = [m for m in sale_movements(http, machine_id) if m["saleId"] == event["saleId"]]
    check(len(movements) == 1, f"SALE movements of the sale: expected 1, got {len(movements)}")
    say(f"stanje prodaje: APPLIED po {seconds:.0f} s, premikov SALE te prodaje: 1")


def archive_reconciliation(http: httpx.Client) -> None:
    """Arhiviranje izdelka z neusklajeno prodajo: 409, po uskladitvi (RESOLVED) 204."""
    machine_id, key, product = prepare(http, 2)
    event = sale_event(machine_id, product, quantity=5)
    sell(http, key, event)
    wait_until(
        lambda: sale_state(http, event["saleId"]) == "NEEDS_RECONCILIATION",
        "NEEDS_RECONCILIATION",
    )
    reason = sale(http, event["saleId"])["inventory"].get("reason")
    left = quantity(http, machine_id)
    say(f"prodaja 5 kosov ob zalogi 2 -> NEEDS_RECONCILIATION ({reason}), zaloga {left}")

    url = f"/api/v1/products/{product['id']}"
    expect(http.delete(url), 409, "PRODUCT_HAS_OPEN_RECONCILIATION")
    say("arhiviranje izdelka -> 409 PRODUCT_HAS_OPEN_RECONCILIATION")

    body = {"resolution": "WRITTEN_OFF", "note": "Demo: razlika odpisana"}
    expect(http.put(f"/api/v1/sales/{event['saleId']}/reconciliation", json=body), 200)
    state = sale_state(http, event["saleId"])
    check(state == "RESOLVED", f"state after reconciliation: expected RESOLVED, got {state}")
    say("PUT /sales/{saleId}/reconciliation (WRITTEN_OFF) -> 200, stanje RESOLVED")

    expect(http.delete(url), 204)
    status = expect(http.get(url), 200)["status"]
    say(f"arhiviranje izdelka -> 204, stanje izdelka {status}")


def temperature(http: httpx.Client) -> None:
    """Dve visoki meritvi (9,5 C): alarm TEMPERATURE_HIGH ACTIVE in e-posta v Mailpit."""
    name = f"Demo temp {uuid4().hex[:6]}"
    machine_id, key = create_machine(http, name)
    try:
        for _ in range(2):
            send_measurement(http, key, machine_id, "9.50")
        say("2 meritvi 9,50 C -> 201")
        found = poll(lambda: alarm(http, machine_id, "TEMPERATURE_HIGH"), 30)
        check(found is not None, "no TEMPERATURE_HIGH alarm after 2 readings of 9.50")
        check(found["status"] == "ACTIVE", f"alarm status {found['status']}")
        say(f"alarm TEMPERATURE_HIGH {found['id']}: ACTIVE")
        subject = poll(lambda: mail_subject(name), 60, 3)
        check(subject is not None, f"no mail in Mailpit for '{name}' within 60 s")
        say(f"e-posta v Mailpit: '{subject}'")
    finally:
        retire(http, machine_id)


def offline(http: httpx.Client) -> None:
    """Ni meritev: alarm OFFLINE; nova meritev ga samodejno razresi (AUTO)."""
    machine_id, key = create_machine(http, f"Demo offline {uuid4().hex[:6]}")
    try:
        thresholds = {
            "maxTempC": "8.0",
            "resetTempC": "7.0",
            "consecutiveReadings": 2,
            "doorOpenMaxSeconds": 120,
            "noDataMaxSeconds": 1,
        }
        expect(http.put(f"/api/v1/thresholds/{machine_id}", json=thresholds), 200)
        send_measurement(http, key, machine_id, "5.00")
        say("prag noDataMaxSeconds 1 s, ena meritev, nato tišina")
        found = poll(lambda: alarm(http, machine_id, "OFFLINE"), 90, 3)
        check(found is not None, "no OFFLINE alarm within 90 s")
        check(found["status"] == "ACTIVE", f"OFFLINE status {found['status']}")
        say(f"alarm OFFLINE {found['id']}: ACTIVE")
        send_measurement(http, key, machine_id, "5.00")

        def resolved() -> dict | None:
            a = alarm(http, machine_id, "OFFLINE")
            return a if a and a["status"] == "RESOLVED" else None

        done = poll(resolved, 90, 3)
        check(done is not None, "OFFLINE not RESOLVED after a fresh measurement (90 s)")
        check(done["resolution"] == "AUTO", f"resolution {done['resolution']}")
        say("nova meritev -> alarm OFFLINE RESOLVED (AUTO)")
    finally:
        retire(http, machine_id)


def smtp_outage(http: httpx.Client) -> None:
    """Mailpit ustavljen: alarm ostane ACTIVE, obvestilo PENDING; po zagonu SENT."""
    name = f"Demo smtp {uuid4().hex[:6]}"
    machine_id, key = create_machine(http, name)
    try:
        compose("stop", "mailpit")
        say("docker compose stop mailpit")
        for _ in range(2):
            send_measurement(http, key, machine_id, "9.50")
        found = poll(lambda: alarm(http, machine_id, "TEMPERATURE_HIGH"), 30)
        check(found is not None, "alarm not opened while SMTP is down")

        def pending() -> dict | None:
            a = alarm(http, machine_id, "TEMPERATURE_HIGH")
            n = a["notification"] if a else None
            return a if n and n["status"] == "PENDING" and n["attempts"] >= 1 else None

        a = poll(pending, 60, 3)
        check(a is not None, "notification did not reach PENDING with attempts >= 1 in 60 s")
        check(a["status"] == "ACTIVE", f"alarm changed to {a['status']}")
        say(f"alarm ACTIVE, obvestilo PENDING (poskusov {a['notification']['attempts']})")
    finally:
        compose("start", "mailpit")
    say("docker compose start mailpit")

    def sent() -> dict | None:
        try:
            a = alarm(http, machine_id, "TEMPERATURE_HIGH")
            return a if a and a["notification"]["status"] == "SENT" and mail_subject(name) else None
        except httpx.HTTPError:
            return None  # Mailpit se še zaganja

    try:
        done = poll(sent, 150, 5)
        check(done is not None, "notification not SENT with mail in Mailpit within 150 s")
        say(f"obvestilo SENT (poskusov {done['notification']['attempts']}), e-posta v Mailpit")
    finally:
        retire(http, machine_id)


def foreign_key(http: httpx.Client) -> None:
    """Ključ avtomata A pošlje meritev za avtomat B: 403 MACHINE_KEY_MISMATCH."""
    a_id, a_key = create_machine(http, f"Demo keyA {uuid4().hex[:6]}")
    b_id, _ = create_machine(http, f"Demo keyB {uuid4().hex[:6]}")
    try:
        response = measure(http, a_key, b_id, "5.00")
        expect(response, 403, "MACHINE_KEY_MISMATCH")
        say("ključ avtomata A, machineId avtomata B -> 403 MACHINE_KEY_MISMATCH")
    finally:
        retire(http, a_id)
        retire(http, b_id)


def retire_with_stock(http: httpx.Client) -> None:
    """Umik avtomata z zalogo: 409 MACHINE_HAS_STOCK; po praznjenju predala 204."""
    machine_id, _, product = prepare(http, 3)
    emptied = False
    try:
        expect(http.delete(f"/api/v1/machines/{machine_id}"), 409, "MACHINE_HAS_STOCK")
        say("umik z zalogo 3 -> 409 MACHINE_HAS_STOCK")
        expect(http.delete(f"/api/v1/inventory/{machine_id}/A1"), 204)
        emptied = True
        expect(http.delete(f"/api/v1/machines/{machine_id}"), 204)
        say("po praznjenju predala A1 -> umik 204")
    finally:
        if not emptied:
            http.delete(f"/api/v1/inventory/{machine_id}/A1")
        retire(http, machine_id)
        http.delete(f"/api/v1/products/{product['id']}")  # arhiv, najboljši poskus


def redeploy(http: httpx.Client) -> None:
    """Ponovni zagon sales-service med klici prek gatewaya: po zagonu zdrav, klici 200."""
    paths = ["/api/v1/machines", "/api/v1/products", "/api/v1/alerts"]
    statuses: list[int] = []
    stop = threading.Event()
    headers = {"Authorization": http.headers["Authorization"]}

    def hammer() -> None:
        with httpx.Client(base_url=str(http.base_url), timeout=10.0) as client:
            while not stop.is_set():
                for path in paths:
                    try:
                        statuses.append(client.get(path, headers=headers).status_code)
                    except httpx.HTTPError:
                        statuses.append(0)
                time.sleep(1)

    worker = threading.Thread(target=hammer)
    worker.start()
    try:
        compose("up", "-d", "--no-deps", "--force-recreate", "--wait", "sales-service")
    finally:
        stop.set()
        worker.join()
    say("docker compose up -d --force-recreate --wait sales-service")
    for path in paths:
        expect(http.get(path), 200)
    bad = sorted({s for s in statuses if s != 200})
    check(not bad, f"gateway non-200 during redeploy: {bad} of {len(statuses)}")
    say(f"sales-service ponovno ustvarjen, zdrav; {len(statuses)} klicev prek gatewaya, vsi 200")


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def jwt_payload(token: str) -> dict:
    segment = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4)))


def sign_hs256(claims: dict, secret: str) -> str:
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = b64url(json.dumps(claims).encode())
    signature = hmac.new(secret.encode(), f"{header}.{body}".encode(), hashlib.sha256).digest()
    return f"{header}.{body}.{b64url(signature)}"


def jwt_scenario(http: httpx.Client) -> None:
    """JWT: popačen podpis -> TOKEN_INVALID, potekel -> TOKEN_EXPIRED, brez JWT v servisu -> 401."""
    token = http.headers["Authorization"].removeprefix("Bearer ")
    claims = jwt_payload(token)
    when = lambda ts: datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")  # noqa: E731
    say(
        f"JWT: sub {claims['sub']}, name '{claims['name']}', "
        f"iat {when(claims['iat'])}, exp {when(claims['exp'])}"
    )
    check(claims["exp"] - claims["iat"] == 8 * 3600, "token lifetime is not 8 h")
    say("veljavnost žetona 8 h (exp - iat)")

    def with_token(value: str) -> httpx.Response:
        return http.get("/api/v1/machines", headers={"Authorization": f"Bearer {value}"})

    head, body, signature = token.split(".")
    flipped = ("A" if signature[0] != "A" else "B") + signature[1:]
    expect(with_token(f"{head}.{body}.{flipped}"), 401, "TOKEN_INVALID")
    say("spremenjen podpis -> 401 TOKEN_INVALID")

    secret = os.environ.get("JWT_SECRET")
    check(bool(secret), "JWT_SECRET is not set (set -a; . ./.env; set +a)")
    now = int(time.time())
    past = dict(claims, iat=now - 7200, exp=now - 3600)
    expect(with_token(sign_hs256(past, secret)), 401, "TOKEN_EXPIRED")
    say("pravilno podpisan žeton z exp v preteklosti -> 401 TOKEN_EXPIRED")

    # neposreden klic servisa mimo gatewaya: servisni žeton in X-Operator-Id, brez JWT
    script = (
        'wget -S -O /dev/null --header "X-Service-Token: $GATEWAY_SERVICE_TOKEN" '
        f'--header "X-Operator-Id: {claims["sub"]}" '
        "{extra}http://localhost:8000/v1/machines 2>&1 | grep -m1 'HTTP/'"
    )

    def direct(extra: str = "") -> str:
        out = compose("exec", "-T", "machine-service", "sh", "-c", script.format(extra=extra))
        return out.stdout.strip()

    try:
        status = direct()
    except subprocess.CalledProcessError as error:
        status = (error.stdout or "").strip()
    check(" 401 " in f"{status} ", f"direct call without JWT: expected 401, got '{status}'")
    say("machine-service neposredno (servisni žeton + X-Operator-Id, brez JWT) -> 401")
    status = direct(f'--header "Authorization: Bearer {token}" ')
    check(" 200 " in f"{status} ", f"direct call with JWT: expected 200, got '{status}'")
    say("isti klic z veljavnim JWT -> 200 (kontrola)")


# --- dnevniki (RabbitMQ, log-service) ------------------------------------------------------


def queue_lines(messages: list[dict], correlation_id: str) -> dict[str, list[str]]:
    """Iz sporočil vrste izbere zapise ene korelacije; vrne `line` po storitvah."""
    result: dict[str, list[str]] = {}
    for message in messages:
        try:
            body = json.loads(message["payload"])
        except (KeyError, ValueError, TypeError):
            continue
        if isinstance(body, dict) and body.get("correlationId") == correlation_id:
            result.setdefault(str(body.get("service")), []).append(str(body.get("line")))
    return result


def missing_services(lines: dict[str, list[str]]) -> list[str]:
    return [name for name in SALE_LOG_SERVICES if name not in lines]


def log_service_url() -> str:
    """Log-service na gostitelju (docs/03 §12.5); LOG_SERVICE_URL iz .env velja samo v Compose."""
    return "http://127.0.0.1:8090"


def log_service_available(
    url: str, token: str, transport: httpx.BaseTransport | None = None
) -> bool:
    """log-service uporabimo samo z žetonom in ko odgovori na /health/ready."""
    if not token:
        return False
    try:
        with httpx.Client(timeout=3.0, transport=transport) as client:
            return client.get(f"{url}/health/ready").status_code == 200
    except httpx.HTTPError:
        return False


def rabbit() -> httpx.Client:
    return httpx.Client(
        base_url=os.environ.get("RABBITMQ_MANAGEMENT_URL", "http://127.0.0.1:15672"),
        auth=(
            os.environ.get("RABBITMQ_ADMIN_USER", "vending_admin"),
            os.environ.get("RABBITMQ_ADMIN_PASSWORD", ""),
        ),
        timeout=10.0,
    )


def queue_depth(client: httpx.Client) -> int:
    return expect(client.get(f"/api/queues/%2F/{LOG_QUEUE}"), 200)["messages"]


def peek_queue(client: httpx.Client) -> list[dict]:
    """Prebere vrsto brez porabe (ack_requeue_true); vidi največ prvih PEEK_LIMIT sporočil."""
    body = {"count": PEEK_LIMIT, "ackmode": "ack_requeue_true", "encoding": "auto"}
    return expect(client.post(f"/api/queues/%2F/{LOG_QUEUE}/get", json=body), 200)


def traced_sale(http: httpx.Client, key: str, machine_id: str, product: dict, trace: str) -> dict:
    event = sale_event(machine_id, product, quantity=1)
    response = http.post(
        "/api/v1/device/sales",
        json=event,
        headers={"X-Machine-Key": key, "X-Trace-Id": trace},
    )
    expect(response, 201)
    return event


def wait_for_trace(client: httpx.Client, trace: str, wanted: Callable[[dict], bool]) -> dict:
    """Počaka, da so v vrsti zapisi korelacije `trace`, ki ustrezajo `wanted`."""
    found: dict[str, list[str]] = {}

    def look() -> bool:
        nonlocal found
        found = queue_lines(peek_queue(client), trace)
        return wanted(found)

    wait_until(look, f"zapisi korelacije {trace} v {LOG_QUEUE}", timeout=45)
    return found


def has_gateway_and_java(lines: dict[str, list[str]]) -> bool:
    return "gateway" in lines and any(name in lines for name in JAVA_SERVICES)


def logs_from_log_service(url: str, token: str, trace: str, expected: list[str]) -> None:
    today = datetime.now(UTC).date().isoformat()
    headers = {"X-Service-Token": token}
    with httpx.Client(base_url=url, headers=headers, timeout=30.0) as client:
        imported = expect(client.post("/logs"), 200)
        say(f"POST /logs -> uvoženo {imported['imported']}, ostane {imported['remaining']}")
        items: list[dict] = []

        def fetch() -> bool:
            nonlocal items
            params = {"correlationId": trace, "limit": 100}
            items = expect(client.get(f"/logs/{today}/{today}", params=params), 200)["items"]
            names = {item["service"] for item in items}
            return all(name in names for name in expected)

        if not poll(lambda: client.post("/logs") and fetch(), 30):
            raise SmokeError(f"log-service: manjkajo zapisi storitev {expected}")
        stamps = [item["timestamp"] for item in items]
        check(stamps == sorted(stamps), "log-service: zapisi niso po času")
        for item in items:
            say(f"{item['service']:<18} {item['line'][:150]}")
        expect(client.delete("/logs"), 204)
        total = expect(client.get(f"/logs/{today}/{today}"), 200)["total"]
        check(total == 0, f"po DELETE /logs je total {total}")
        say("DELETE /logs -> 204, GET -> total 0")


def logging_scenario(http: httpx.Client) -> None:
    """Prodaja z znanim X-Trace-Id: zapisi gatewaya in storitev z istim correlation ID."""
    machine_id, key, product = prepare(http, 5)
    trace = str(uuid4())
    event = traced_sale(http, key, machine_id, product, trace)
    say(f"prodaja {event['saleId']} z X-Trace-Id {trace}")
    wait_until(lambda: sale_state(http, event["saleId"]) == "APPLIED", "outbox -> APPLIED")

    url = log_service_url()
    token = os.environ.get("LOG_SERVICE_TOKEN", "")
    if log_service_available(url, token):
        say("log-service dosegljiv: uvoz iz RabbitMQ, iskanje po korelaciji, brisanje")
        logs_from_log_service(url, token, trace, list(SALE_LOG_SERVICES))
        return

    say("log-service ni dosegljiv: berem vrsto vending.logs.q prek RabbitMQ API")
    with rabbit() as client:
        say(f"v vrsti {queue_depth(client)} sporočil (vidi se prvih {PEEK_LIMIT})")
        lines = wait_for_trace(client, trace, has_gateway_and_java)
    for service, service_lines in lines.items():
        for line in service_lines:
            say(f"{service:<18} {line[:150]}")
    missing = missing_services(lines)
    if missing:
        say(f"brez zapisov: {', '.join(missing)}")


def rabbit_down(http: httpx.Client) -> None:
    """RabbitMQ ustavljen: prodaja in meritev uspeta, ostalo teče; po zagonu zapisi spet v vrsti."""
    machine_id, key, product = prepare(http, 5)
    compose("stop", "-t", "0", "rabbitmq")
    try:
        say("docker compose stop rabbitmq")
        outage = str(uuid4())
        event = traced_sale(http, key, machine_id, product, outage)
        send_measurement(http, key, machine_id, "4.0")
        say("prodaja in meritev med izpadom: 201")
        wait_until(lambda: sale_state(http, event["saleId"]) == "APPLIED", "outbox -> APPLIED")
        ps = compose("ps", "--format", "{{.Service}} {{.Health}}").stdout.split("\n")
        sick = [row for row in ps if row.strip() and not row.endswith(" healthy")]
        check(not sick, f"storitve niso healthy: {sick}")
        say(f"vseh {len(ps) - 1} zagnanih zabojnikov healthy")
    finally:
        compose("up", "-d", "--wait", "rabbitmq")
    say("docker compose up -d --wait rabbitmq")
    fresh = str(uuid4())
    machine_id, key, product = prepare(http, 5)
    traced_sale(http, key, machine_id, product, fresh)
    with rabbit() as client:
        lines = wait_for_trace(client, fresh, has_gateway_and_java)
        buffered = queue_lines(peek_queue(client), outage)
    say(f"novi zapisi v vrsti: {', '.join(sorted(lines))}")
    say(f"zapisi iz izpada, ki so počakali v pomnilniku: {', '.join(sorted(buffered)) or 'ni'}")


def monitor_urls() -> dict[str, str]:
    """Nastavljeni monitorji iz HEARTBEAT_URL_*; nenastavljene izpiše in preskoči."""
    urls = {}
    for name in MONITORS:
        variable = f"HEARTBEAT_URL_{name.upper()}"
        url = os.environ.get(variable, "").strip().rstrip("/")
        if url:
            urls[name] = url
        else:
            say(f"monitor {name}: {variable} ni nastavljen, preskočen")
    return urls


def monitor_client(url: str) -> httpx.Client:
    """Odjemalec za en monitor; dolga časovna omejitev, ker se uspan monitor zbuja."""
    return httpx.Client(base_url=url, timeout=60.0)


def monitor_live(client: httpx.Client) -> bool:
    try:
        return client.get("/health/live").status_code == 200
    except httpx.HTTPError:
        return False


def monitor_status(client: httpx.Client) -> dict[str, str]:
    """Ime storitve -> UP/DOWN iz GET /status; prazno, če monitor ne odgovori."""
    try:
        response = client.get("/status")
    except httpx.HTTPError:
        return {}
    if response.status_code != 200:
        return {}
    return {service["imeStoritve"]: service["status"] for service in response.json()["storitve"]}


def wait_in_every_monitor(
    clients: dict[str, httpx.Client], wanted: Callable[[dict[str, str]], bool], what: str
) -> None:
    """Počaka, da stanje v vsakem monitorju ustreza `wanted`; sicer napaka z imenom monitorja."""
    for name, client in clients.items():
        found = poll(lambda c=client: wanted(monitor_status(c)), MONITOR_WAIT_SECONDS, 5)
        check(bool(found), f"monitor {name}: {what}")


def all_up(statuses: dict[str, str]) -> bool:
    return all(statuses.get(service) == "UP" for service in MONITORED)


def only_stopped_down(statuses: dict[str, str]) -> bool:
    others = [service for service in MONITORED if service != STOPPED]
    return statuses.get(STOPPED) == "DOWN" and all(statuses.get(s) == "UP" for s in others)


def heartbeat(http: httpx.Client) -> None:
    """Ustavljen product-service: monitorji ga pokažejo DOWN, po zagonu spet UP."""
    urls = monitor_urls()
    check(bool(urls), "noben monitor ni nastavljen (HEARTBEAT_URL_ALES, _NEJC, _DARKO v .env)")
    clients = {name: monitor_client(url) for name, url in urls.items()}
    try:
        for name, client in clients.items():
            woke = poll(lambda c=client: monitor_live(c), WAKE_SECONDS, 5)
            check(bool(woke), f"monitor {name} se ne zbudi v {WAKE_SECONDS} s")
        say(f"monitorji budni: {', '.join(clients)}")
        wait_in_every_monitor(clients, all_up, "vseh 7 storitev ni UP")
        say("vseh 7 storitev UP v vsakem monitorju")

        compose("stop", STOPPED)
        try:
            say(f"docker compose stop {STOPPED}")
            wait_in_every_monitor(
                clients, only_stopped_down, f"{STOPPED} ni DOWN ali ostale niso UP"
            )
            say(f"{STOPPED} DOWN v vsakem monitorju, ostalih 6 UP")
        finally:
            compose("start", STOPPED)
        say(f"docker compose start {STOPPED}")
        wait_in_every_monitor(clients, all_up, f"{STOPPED} po zagonu ni UP")
        say(f"{STOPPED} spet UP v vsakem monitorju")

        for name, client in clients.items():
            history = client.get(f"/heartbeats/{STOPPED}", params={"limit": 5}).json()
            say(f"zadnji heartbeati v monitorju {name}:")
            for item in history["items"]:
                say(f"  {item['prejetOb']} {item['status']} {item['odzivniCasMs']} ms")
    finally:
        for client in clients.values():
            client.close()


# Scenariji, ki zabojnik ustavijo ali ponovno ustvarijo (vedno ga povrnejo): le z imenom ali --all.
DISRUPTIVE = {"inventory-down", "smtp-outage", "redeploy", "rabbit-down", "heartbeat"}

SCENARIOS = {
    "refill": refill,
    "repeated-sale": repeated_sale,
    "inventory-down": inventory_down,
    "archive-reconciliation": archive_reconciliation,
    "temperature": temperature,
    "offline": offline,
    "smtp-outage": smtp_outage,
    "foreign-key": foreign_key,
    "retire-with-stock": retire_with_stock,
    "redeploy": redeploy,
    "jwt": jwt_scenario,
    "logging": logging_scenario,
    "rabbit-down": rabbit_down,
    "heartbeat": heartbeat,
}


def main(argv: list[str] | None = None, transport: httpx.BaseTransport | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if "-h" in args or "--help" in args:
        print(__doc__)
        return 0
    if "--all" in args:
        args = [a for a in args if a != "--all"] or list(SCENARIOS)
    names = args or [name for name in SCENARIOS if name not in DISRUPTIVE]
    unknown = [name for name in names if name not in SCENARIOS]
    if unknown:
        print(f"Neznan scenarij: {', '.join(unknown)}. Na voljo: {', '.join(SCENARIOS)}")
        return 1
    email = os.environ.get("BOOTSTRAP_OPERATOR_EMAIL")
    password = os.environ.get("BOOTSTRAP_OPERATOR_PASSWORD")
    if not email or not password:
        print("Nastavi BOOTSTRAP_OPERATOR_EMAIL in BOOTSTRAP_OPERATOR_PASSWORD (iz .env).")
        return 1
    gateway = os.environ.get("GATEWAY_URL", "http://localhost:8080")

    with httpx.Client(base_url=gateway, timeout=15.0, transport=transport) as http:
        name = "prijava"
        try:
            login(http, email, password)
            for name in names:
                scenario = SCENARIOS[name]
                print(f"== {name}: {scenario.__doc__.splitlines()[0]}")
                scenario(http)
                print(f"OK {name}")
        except (SmokeError, httpx.HTTPError, subprocess.SubprocessError, KeyError) as error:
            print(f"FAIL {name}: {error!r}" if not str(error) else f"FAIL {name}: {error}")
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
