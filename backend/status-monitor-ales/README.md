# Status Monitor (Aleš)

Storitev za spremljanje delovanja (Heartbeat / Status Monitor), naloga 5. Sprejema heartbeate komponent skupine, jih hrani v svoji bazi PostgreSQL in kaže, kaj deluje. Teče v oblaku (Render + Neon), zato ni del lokalnega `docker-compose.yml`. Pogodba klicev je v `docs/03` §13, specifikacija v `openapi.yaml`.

Java 21, Spring Boot 4.1, Maven, `JdbcClient` (brez JPA), Flyway. Swagger UI je na `/docs`, specifikacija na `/openapi.json`.

## Klici

| Klic | Namen |
|---|---|
| `POST /heartbeats` | beleženje heartbeata (glava `X-Heartbeat-Key`) |
| `GET /status` | trenutni status vseh storitev |
| `GET /status/{imeStoritve}` | podrobnosti in čas zadnjega heartbeata |
| `GET /heartbeats/{imeStoritve}?limit&offset` | zgodovina, najnovejši najprej |
| `GET /health/live`, `GET /health/ready` | sondi (`live` ne bere baze, `ready` jo) |

Storitev je `DOWN`, če se še ni javila, je zadnji heartbeat starejši od `DOWN_AFTER_SECONDS` (strogo več) ali je zadnji javljeni status `DOWN`. Stanje se izračuna ob branju. Čas `prejetOb` določi monitor.

## Okolje

| Spremenljivka | Privzeto |
|---|---|
| `PORT` | 8000 (na Renderju ga določi ponudnik) |
| `SPRING_DATASOURCE_URL` | obvezno, `jdbc:postgresql://<gostitelj>/<baza>?sslmode=require` |
| `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | obvezno |
| `HEARTBEAT_API_KEY` | obvezno; brez njega se storitev ne zažene |
| `EXPECTED_SERVICES` | machine-service, monitoring-service, sales-service, product-service, inventory-service, log-service, gateway |
| `DOWN_AFTER_SECONDS` | 90 |
| `HISTORY_DAYS` | 7 (starejše zapise brišemo ob zagonu in nato največ enkrat na uro) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,https://localhost:5443` (samo `GET`, `*` ni dovoljen) |

Ključ je skupen vsem trem monitorjem: `openssl rand -hex 32`. Nikoli ga ne shranjuj v repozitorij.

## Lokalni zagon

```bash
docker run -d --name monitor-db -p 5432:5432 -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=monitor postgres:17-alpine

export JAVA_HOME=/opt/homebrew/opt/openjdk@21   # Java 21
export HEARTBEAT_API_KEY=$(openssl rand -hex 32)
export SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/monitor
export SPRING_DATASOURCE_USERNAME=postgres SPRING_DATASOURCE_PASSWORD=pw
./mvnw spring-boot:run          # http://localhost:8000/docs
```

Zabojnik (kot na Renderju, z omejitvijo 512 MB):

```bash
docker build -t status-monitor-ales .
docker run --rm --memory 512m -p 10000:10000 -e PORT=10000 \
  -e HEARTBEAT_API_KEY -e SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:5432/monitor \
  -e SPRING_DATASOURCE_USERNAME=postgres -e SPRING_DATASOURCE_PASSWORD=pw status-monitor-ales
```

Testi in lint (potrebujeta Docker za Testcontainers): `./mvnw -B verify`.

## Primeri

```bash
export URL=http://localhost:8000
curl -i -X POST "$URL/heartbeats" -H "X-Heartbeat-Key: $HEARTBEAT_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"imeStoritve":"gateway","status":"UP","odzivniCasMs":42}'
curl -s "$URL/status"
curl -s "$URL/status/gateway"
curl -s "$URL/heartbeats/gateway?limit=5"
```

V Swagger UI na `/docs` pritisni **Authorize**, vnesi ključ in preizkusi vse štiri klice.

## Napake

Vse napake imajo telo `{code, message, traceId}`: 401 `UNAUTHENTICATED`, 404 `SERVICE_NOT_FOUND` / `NOT_FOUND`, 405 `METHOD_NOT_ALLOWED`, 422 `VALIDATION_ERROR` (tudi neveljaven JSON, ulomek ali niz v `odzivniCasMs`, `limit` zunaj 1–1000), 503 `DEPENDENCY_UNAVAILABLE` (baza spi ali ni dosegljiva).

## Namestitev v oblak

Render (Web Service, Docker, paket Free) in Neon (PostgreSQL). Postopek je v issue #224; nastavitve:

- Root Directory `backend/status-monitor-ales`, Docker, Health Check Path `/health/live` (ne `/health/ready`, ta bi zbujal bazo).
- Okolje: `SPRING_DATASOURCE_URL` (`jdbc:postgresql://<gostitelj>/<baza>?sslmode=require`), `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `HEARTBEAT_API_KEY`, `CORS_ORIGINS`. `PORT` nastavi Render.
- Neon: uporabi neposreden naslov (brez `-pooler`), ker Flyway potrebuje navadno povezavo. Povezave se ne držijo odprte, zato Neon lahko zaspi; prvi klic po spanju traja do približno 10 s.
- Brezplačni Render po 15 minutah brez prometa ustavi storitev; prva zahteva jo zbudi.
