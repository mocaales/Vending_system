# Vending System

[![CI](https://github.com/mocaales/Vending_system/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/mocaales/Vending_system/actions/workflows/ci-cd.yml)

Mikrostoritveni sistem za operaterja, ki upravlja več prodajnih avtomatov (meso, mleko, jajca). Operater v spletni aplikaciji ureja avtomate, izdelke in polnitve ter spremlja prodajo, temperaturo in alarme. Kupec na javni strani vidi zemljevid avtomatov in razpoložljive izdelke. Avtomate nadomešča simulator. Ob previsoki temperaturi, izgubi povezave ali nizki zalogi sistem odpre alarm in pošlje e-pošto.

Projekt pri predmetu Storitveno usmerjene arhitekture (FERI UM), skupina_10, november 2026.

## Ekipa

| Član | Komponente |
|---|---|
| Aleš Močnik | Machine Service, Monitoring Service, Sales Service, `docker-compose.yml` |
| Nejc Cekuta | Product Service, Inventory Service, simulator, skripte `seed.py` in `export_openapi.py`, Web UI (izdelki, kategorije, zaloga) |
| Darko Sever | Frontend (Web UI brez izdelkov, kategorij in zaloge; Frontend API in API Gateway), opravilo `smoke` v CI |

## Struktura repozitorija

| Mapa | Vsebina | Lastnik |
|---|---|---|
| `frontend/` | Web UI (React, TypeScript, Vite) | Darko; izdelki, kategorije in zaloga Nejc |
| `backend/` | 5 poslovnih storitev, API Gateway in Frontend API, simulator, skripte (seed, izvoz OpenAPI, smoke test) | Aleš, Nejc, Darko ([backend/README.md](backend/README.md)) |
| `docs/` | dokumentacija in potrjena zasnova | skupno |
| `.github/workflows/` | CI (GitHub Actions) | skupno |

## Dokumentacija

| Dokument | Vsebina |
|---|---|
| [docs/01-arhitektura.md](docs/01-arhitektura.md) | kako sistem deluje: komponente, tokovi, stanja, varnost, zagon v Dockerju |
| [docs/02-razdelitev-dela.md](docs/02-razdelitev-dela.md) | kdo kaj dela, mejniki, demonstracija, sprejete odločitve |
| [docs/03-api-pogodbe.md](docs/03-api-pogodbe.md) | API: konvencije, dogodka, končne točke, kode napak |
| [docs/skupina_10.pdf](docs/skupina_10.pdf) | potrjena idejna zasnova (izhodišče obsega); nastala pred posodobitvijo zahtev predmeta, zato pri razlikah velja `docs/01`–`03` (tehnologije, baze, prijava, končne točke) |

## Tehnologije

| Področje | Izbira |
|---|---|
| Zaledje | Java 21 + Spring Boot 4.1 (Machine, Monitoring, Sales), Python 3.12 + FastAPI (Product, Inventory, simulator), Node.js 24 + Express + TypeScript (gateway) |
| Spletni vmesnik | React, TypeScript, Vite, Leaflet |
| Baze | PostgreSQL 17, ena baza v svojem zabojniku na komponento (šest) |
| Prijava | JWT, ki ga izda gateway; računi operaterjev v bazi gatewaya |
| E-pošta | SMTP (lokalno Mailpit) |
| Zagon | en zabojnik na komponento, Docker Compose, OpenAPI na komponento |

## CI (GitHub Actions)

Potek `CI` ([.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml)) teče ob PR v `main` in ob pushu v `main`. Komponente se odkrijejo samodejno po datoteki: `pyproject.toml`, `pom.xml` ali `package.json` v `backend/*/` ali `package.json` v `frontend/`; vsak `Dockerfile` v `backend/*/` se gradi kot slika. Dokler kode ni, opravila uspejo z obvestilom.

| Oznaka | lint | build | test |
|---|---|---|---|
| `pyproject.toml` (Python) | `ruff check`, `ruff format --check` | `python -m build` | `pytest --cov` |
| `pom.xml` (Java) | `mvn validate` (Spotless/Checkstyle v pom) | `mvn -DskipTests package` | `mvn verify` (JaCoCo v pom) |
| `package.json` (Node, frontend) | `npm run lint` | `npm run build` | `npm test` |
| `Dockerfile` (vsaka `backend/*/`) | — | `docker build` | — |

Napaka v eni komponenti opravilo ustavi z napako, ki našteje komponente, ki niso uspele. Artefakti: `backend-dist`, `backend-jars`, `backend-node-dist`, `frontend-dist` (build) ter `backend-coverage`, `java-coverage`, `node-coverage`, `frontend-coverage` (test).

`lint`, `build` in `test` so obvezna preverjanja za združitev v `main`. Opravilo `smoke` (`docker compose up --wait`, `backend/export_openapi.py --check`, `backend/smoke_test.py`) teče ob vsakem PR in na `main`, a ni obvezno preverjanje. Deploya ni.

## Monitorji v oblaku

Vsak član ima svoj monitor delovanja storitev (Naloga 5). Pogodba: [docs/03 §13](docs/03-api-pogodbe.md#13-heartbeat-in-monitorji-načrtovano).

| Monitor | Stanje storitev | Swagger |
|---|---|---|
| Aleš (Spring Boot, Render + Neon) | [/status](https://vending-system-qb3z.onrender.com/status) | [/docs](https://vending-system-qb3z.onrender.com/docs) |
| Darko (Express/TS, Render + Neon) | [/status](https://vending-monitor-darko.onrender.com/status) | [/docs](https://vending-monitor-darko.onrender.com/docs) |
| Nejc (FastAPI, Render + Neon) | [/status](https://vending-monitor-nejc.onrender.com/status) | [/docs](https://vending-monitor-nejc.onrender.com/docs) |

Na brezplačnem paketu se monitor brez prometa ustavi, zato prva zahteva lahko traja dlje. Lokalne storitve mu javljajo, ko so v `.env` nastavljeni `HEARTBEAT_URL_ALES`, `HEARTBEAT_URL_NEJC`, `HEARTBEAT_URL_DARKO` in `HEARTBEAT_API_KEY`.

## Lokalni zagon

```bash
cp .env.example .env                          # izpolni gesla baz, JWT_SECRET (openssl rand -hex 32), prvega operaterja in ključe RABBITMQ_*_PASSWORD, LOG_SERVICE_TOKEN, LOG_DB_PASSWORD, LOG_DB_APP_PASSWORD
docker compose up -d --build --wait           # 7 komponent, 7 baz, Mailpit, RabbitMQ, frontend
pip install httpx pyyaml                      # enkrat, za skripte v backend/
set -a; . ./.env; set +a                      # spremenljivke v lupino za skripte (potreben tudi JWT_SECRET)
python backend/seed.py                        # začetni podatki prek gatewaya, ključi za simulator
python backend/smoke_test.py                  # glavni tok od prijave do alarma
```

Simulator se ne zažene sam: `docker compose --profile sim up -d simulator`.

Lokalno je privzeto HTTP. HTTPS prek TLS proxyja (Caddy, lokalna CA): `docker compose --profile tls up -d --build --wait`, nato `curl -k https://localhost:8443/health/ready`. Brskalnik ob prvem obisku opozori na nezaupanja vreden certifikat; `CORS_ORIGINS` mora vsebovati `https://localhost:5443` (kot v `.env.example`).

| Naslov | Namen |
|---|---|
| http://localhost:5173 | Web UI |
| http://localhost:8080 | API Gateway |
| http://localhost:8025 | Mailpit |
| http://127.0.0.1:8090 | Log-service (`/logs`, glava `X-Service-Token: $LOG_SERVICE_TOKEN`) |
| http://localhost:15672 | RabbitMQ management UI (prijava: `RABBITMQ_ADMIN_USER` in `RABBITMQ_ADMIN_PASSWORD` iz `.env`) |
| https://localhost:5443 | Web UI prek HTTPS (profil `tls`) |
| https://localhost:8443 | API Gateway prek HTTPS (profil `tls`) |

Registracije ni; prvega operaterja ustvari gateway iz `BOOTSTRAP_OPERATOR_EMAIL` in `BOOTSTRAP_OPERATOR_PASSWORD`. Tabele ustvarijo migracije vsake komponente ob zagonu (Flyway pri Javi, Alembic pri Pythonu, node-pg-migrate pri gatewayu). Podrobnosti: [docs/01 §10](docs/01-arhitektura.md#10-zagon-v-dockerju).

## Demonstracija

Scenariji in koraki: [backend/README.md](backend/README.md#demo-scenariji). Za zagovor:

```bash
set -a; . ./.env; set +a
python backend/demo_scenarios.py                 # varni nabor (9 scenarijev, tudi `logging`)
python backend/demo_scenarios.py rabbit-down     # RabbitMQ ustavljen, prodaja in meritev še delata (gateway po popravku #213)
```

Beleženje (docs/03 §12): vsaka komponenta pošilja zapise prek RabbitMQ v vrsto `vending.logs.q`, v management UI (http://localhost:15672, Queues) se vidi število sporočil. Scenarij `logging` naredi prodajo z znanim `X-Trace-Id` in pokaže zapise gatewaya in storitev z istim correlation ID. Če je log-service dosegljiv, ga uporabi neposredno, sicer prebere vrsto prek RabbitMQ API.

Klici log-service (žeton iz `.env`, ne iz repozitorija; smoke test jih preveri s prodajo):

```bash
export LOG_SERVICE_TOKEN=<vrednost iz .env>
curl -s -X POST http://127.0.0.1:8090/logs -H "X-Service-Token: $LOG_SERVICE_TOKEN"            # uvoz iz RabbitMQ v bazo
curl -s "http://127.0.0.1:8090/logs/2026-12-15/2026-12-15?correlationId=<X-Trace-Id>" -H "X-Service-Token: $LOG_SERVICE_TOKEN"   # izpis po datumih
curl -s -o /dev/null -w "%{http_code}\n" -X DELETE http://127.0.0.1:8090/logs -H "X-Service-Token: $LOG_SERVICE_TOKEN"        # brisanje (204)
```

### Heartbeat in monitorji (Naloga 5)

Nastavitev v `.env` (vrednosti niso v repozitoriju; ključ dobiš od člana po zasebnem kanalu):

- `HEARTBEAT_URL_ALES`, `HEARTBEAT_URL_NEJC`, `HEARTBEAT_URL_DARKO`: naslovi iz tabele [Monitorji v oblaku](#monitorji-v-oblaku), `https`, brez poti;
- `HEARTBEAT_API_KEY`: skupni ključ treh monitorjev.

Po spremembi naslovov znova zgradi sklad (`docker compose up -d --build --wait`), ker Web UI naslove dobi ob gradnji.

Predstavitev:

1. Nekaj minut pred zagovorom odpri `/status` vseh treh monitorjev; brezplačen monitor po 15 minutah brez prometa zaspi in se zbuja približno minuto.
2. Swagger v oblaku (`/docs` iz tabele): `GET /status`, `POST /heartbeats` z gumbom **Authorize**.
3. Web UI → **Stanje storitev** (http://localhost:5173/stanje): vse storitve `UP` v vseh treh monitorjih.
4. Scenarij: `product-service` ustavi, počaka, da je v vsakem monitorju `DOWN`, in ga znova zažene.

   ```bash
   set -a; . ./.env; set +a
   python backend/demo_scenarios.py heartbeat
   ```

5. Zgodovina: `GET /heartbeats/product-service?limit=5` v Swaggerju monitorja (scenarij jo izpiše tudi sam).

Po delu sklad ustavi (`docker compose stop`) ali izprazni `HEARTBEAT_URL_*`, da storitve ne pošiljajo neprekinjeno in se brezplačne ure (Render, Neon) ne porabijo.
