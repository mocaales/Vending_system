# Vending System – Web UI

React + TypeScript + Vite spletni vmesnik za sistem upravljanja prodajnih avtomatov.

## Ukazi

```bash
npm ci            # namesti odvisnosti
npm run dev       # razvojni strežnik na http://localhost:5173
npm run build     # produkcijska gradnja v dist/
npm run lint      # ESLint + Prettier preveritev
npm run lint:fix  # samodejni popravki
npm test          # Vitest testi (enotski)
npm run e2e       # Playwright E2E testi (potrebuje tekoč Compose; glej spodaj)
npm run gen:types  # po spremembi katerega koli openapi.yaml
```

Tipi odjemalca v `src/api/generated/` so generirani iz `backend/*/openapi.yaml` in so v gitu (Docker gradi samo iz `frontend/`). `npm test` pade, če generirani tipi niso osveženi.

## Konfiguracija

`VITE_API_URL` kaže na gateway (privzeto `http://localhost:8080`). Vite bere `.env` iz korenskega imenika repozitorija (`envDir: '..'`). V kodi ni skrivnosti.

## Več

- Tipi odjemalca so ročno napisani; generiranje iz `backend/gateway/openapi.yaml` je načrtovano (#129)
- Zabojnik: večstopenjska gradnja, statične datoteke streže `nginx-unprivileged:alpine` na vratih 5173
- Struktura: [docs/01](../docs/01-arhitektura.md#9-struktura-komponent)

## Prijava

Prvi operater nastane iz `BOOTSTRAP_OPERATOR_EMAIL` in `BOOTSTRAP_OPERATOR_PASSWORD` v `.env`.
Nadaljnje račune ustvari operater na zaslonu Operaterji.
Lastno geslo se spremeni na zaslonu Moj račun; novi žeton takoj nadomesti prejšnjo sejo.

## E2E testi (Playwright)

End-to-end testi tečejo proti pravemu stacku (brez mocka). Prvi zagon:

```bash
# 1) zaženi stack in seed podatkov
docker compose up -d
python backend/seed.py

# 2) namesti Playwright brskalnike (enkrat)
cd frontend
npm run e2e:install

# 3) poženi teste
npm run e2e        # terminal + HTML poročilo v playwright-report/
npm run e2e:ui     # interaktivni UI
```

Env spremenljivke (testi delajo s privzetki, če `.env` ni posebej nastavljen):

- `E2E_ADMIN_EMAIL` (privzeto `operater@vending.local` – enako `BOOTSTRAP_OPERATOR_EMAIL`)
- `E2E_ADMIN_PASSWORD` (privzeto `admin-pass-1234`; postavi na pravo `BOOTSTRAP_OPERATOR_PASSWORD`)
- `E2E_BASE_URL` (privzeto `http://localhost:5173`)

Scenariji: prijava/odjava z napačnim geslom in potekom seje, javni zemljevid in iskanje izdelka, kreacija avtomata s ključem, nov izdelek, nastavitev predala + sled v Premikih, potrditev alarma (če obstaja), prenos CSV iz Poročil. Posnetki, video in trace se shranijo samo ob napakah (`test-results/`, `playwright-report/` – oba v `.gitignore`).

CI opravilo za E2E v tem repu zaenkrat ni vključeno (gre proti polnemu Compose stacku, kar je težje postaviti v CI); poženi lokalno pred PR-om.
