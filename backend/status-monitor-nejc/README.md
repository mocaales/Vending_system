# status-monitor-nejc

Heartbeat / status monitor (Nejc), FastAPI. Komponente Vending sistema javljajo, da delujejo
(`POST /heartbeats`); monitor zapise hrani v svoji bazi PostgreSQL in kaže stanje storitev.

Pogodba: [docs/03 §13](../../docs/03-api-pogodbe.md#13-heartbeat-in-monitorji-načrtovano), enaka
za vse tri monitorje. Monitor ne teče v lokalnem Compose; namesti se v oblak (Render + Neon, #225).

## Spremenljivke okolja

| Spremenljivka | Privzeto | Namen |
|---|---|---|
| `PORT` | 8000 | vrata; Render jih nastavi sam |
| `DATABASE_URL` | obvezno | `postgresql://…` (Neon z `sslmode=require`); gonilnik psycopg doda monitor |
| `HEARTBEAT_API_KEY` | obvezno | skupni ključ treh monitorjev; brez njega se monitor ne zažene |
| `EXPECTED_SERVICES` | 7 imen iz §13.3 | pričakovane storitve, ločene z vejico |
| `DOWN_AFTER_SECONDS` | 90 | prag za `DOWN` (v odgovoru `pragSekund`) |
| `HISTORY_DAYS` | 7 | starejši zapisi se brišejo ob zagonu in nato največ enkrat na uro |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,https://localhost:5443` | izvori Web UI, samo `GET`; `*` ni dovoljen |

## Lokalni zagon v zabojniku

```bash
docker network create monitor
docker run -d --rm --name monitor-db --network monitor \
  -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=monitor postgres:17-alpine
docker build -t status-monitor-nejc backend/status-monitor-nejc
docker run --rm --network monitor -p 10000:10000 -e PORT=10000 \
  -e DATABASE_URL=postgresql://postgres:pw@monitor-db/monitor \
  -e HEARTBEAT_API_KEY=local-test-key status-monitor-nejc
```

Preizkus:

```bash
export URL=http://localhost:10000
curl -i "$URL/status"
curl -i -X POST "$URL/heartbeats" -H "X-Heartbeat-Key: local-test-key" \
  -H 'Content-Type: application/json' \
  -d '{"imeStoritve":"gateway","status":"UP","odzivniCasMs":42}'
curl -s "$URL/status/gateway"
curl -s "$URL/heartbeats/gateway?limit=5"
```

Swagger UI: `/docs` (ključ vneseš z gumbom **Authorize**). Specifikacija: `/openapi.json`.

## Razvoj

```bash
cd backend/status-monitor-nejc
python -m venv .venv && .venv/Scripts/pip install -e ".[dev]"   # Linux: .venv/bin/pip
.venv/Scripts/python -m pytest        # integracijski testi potrebujejo Docker (Testcontainers)
.venv/Scripts/python export_openapi.py   # po spremembi poti ali modelov osveži openapi.yaml
```
