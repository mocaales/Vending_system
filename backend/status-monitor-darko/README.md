# status-monitor-darko

Heartbeat / status monitor (Darko). Komponente Vending sistema javljajo, da delujejo
(`POST /heartbeats`); ta storitev zapise hrani v svoji bazi PostgreSQL in kaze stanje.

Pogodba: [docs/03-api-pogodbe.md §13](../../docs/03-api-pogodbe.md#13-heartbeat-in-monitorji-načrtovano).
Monitor ne tece v lokalnem Compose; namesce se v oblak (Render + Neon, glej issue #226).

## Spremenljivke okolja

| Spremenljivka        | Privzeto                                       | Obvezno | Namen                                                 |
| -------------------- | ---------------------------------------------- | ------- | ----------------------------------------------------- |
| `PORT`               | 8000                                           | ne      | vrata; Render jih nastavi sam                         |
| `DATABASE_URL`       | —                                              | da      | PostgreSQL povezava (z `sslmode=require` za Neon)     |
| `HEARTBEAT_API_KEY`  | —                                              | da      | skupni kljuc treh monitorjev; brez njega se ne zazene |
| `EXPECTED_SERVICES`  | 7 imen iz §13                                  | ne      | pricakovane storitve, locene z vejico                 |
| `DOWN_AFTER_SECONDS` | 90                                             | ne      | prag za `DOWN` (vrednost se vrne kot `pragSekund`)    |
| `HISTORY_DAYS`       | 7                                              | ne      | koliko dni zgodovine hrani                            |
| `CORS_ORIGINS`       | localhost:5173, 127.0.0.1:5173, localhost:5443 | ne      | dovoljeni izvori, brez `*`                            |

## Lokalni razvoj

```bash
npm install
# v .env nastavi DATABASE_URL in HEARTBEAT_API_KEY
npm run dev
```

Preizkus:

```bash
export URL=http://localhost:8000
curl -i "$URL/status"
curl -i -X POST "$URL/heartbeats" \
  -H "X-Heartbeat-Key: $HEARTBEAT_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"imeStoritve":"gateway","status":"UP","odzivniCasMs":42}'
curl -s "$URL/status/gateway"
curl -s "$URL/heartbeats/gateway?limit=5"
```

Swagger UI: `/docs`. Specifikacija: `/openapi.json`.

## Testi

```bash
npm test
```

Testi uporabljajo Testcontainers (`postgres:17-alpine`), zato potrebujejo delujoc Docker.
