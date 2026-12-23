# API pogodbe (načrtovano)

Referenca končnih točk. Izhodišče za obseg: [skupina_10.pdf](skupina_10.pdf), ki je starejši od posodobitve zahtev; pri razlikah velja ta dokument. Delovanje: [01-arhitektura.md](01-arhitektura.md). Lastniki: [02-razdelitev-dela.md](02-razdelitev-dela.md). Sprejete odločitve: [02](02-razdelitev-dela.md#sprejete-odločitve).

## 1. Konvencije

| Tema | Pravilo |
|---|---|
| Poti | storitve `/v1/...`; gateway `/api/v1/...` (pot storitve z dodano predpono `/api`). Tabele spodaj navajajo pot storitve; drugačna pot gatewaya je v opombi. Izjema: log-service (`/logs`, [§12](#12-beleženje-in-log-service)). |
| Kdo kliče | `OPERATOR` (JWT gatewaya), `MACHINE` (`X-Machine-Key`), `PUBLIC` (brez prijave), ali ime storitve (`X-Service-Token`); `frontend-api` je modul gatewaya in uporablja `GATEWAY_SERVICE_TOKEN` |
| Glave | `X-Trace-Id` povsod; `Authorization: Bearer <accessToken>` za `OPERATOR`; gateway odstrani identitetne glave odjemalca, nato doda `X-Operator-Id` in svoj `X-Service-Token` ter nespremenjen `Authorization` posreduje storitvi. Storitev preveri JWT; manjkajoč ali neveljaven JWT pri operaterskem klicu vrne 401. |
| Tipi | ID-ji so UUID, `slotCode` je niz (npr. `"A1"`); denar in temperature decimalni niz (`"2.50"`); časi ISO-8601 UTC s `Z`; datumi `YYYY-MM-DD` (UTC; `expiryDate` je lokalni datum Europe/Ljubljana, [01 §6.4](01-arhitektura.md#64-predal-in-polnitev)); enumi `UPPER_SNAKE` |
| Zahteve | neznana polja: 422; omejitve polj so navedene samo pri modelu |
| Seznami | `limit` (privzeto 50, največ 200), `offset`; odgovor `{items, total, limit, offset}` |
| Ponovni poskusi | samo GET in idempotentni klici |
| Brisanje | `DELETE` je logičen umik ali arhivacija (ponovitev 204), razen kjer opomba pove, da je izbris trajen (ponovitev 404) |
| Zdravje | `/health/live`, `/health/ready` v vseh komponentah (v storitvah interno); niso v OpenAPI |

Gateway zavrne vse poti, ki niso naštete. Ključ avtomata velja samo za `POST /api/v1/device/sales` in `POST /api/v1/device/measurements`; operaterski poti `/api/v1/sales` in `/api/v1/measurements` teh dveh POST klicev ne izpostavljata. Prehodno usmerjanje velja samo za vrstice s klicateljem `OPERATOR`; vrstic z imenom storitve ali opombo "interno" gateway nikoli ne usmeri.

JWT je potreben samo pri operaterski zahtevi, ki jo gateway pošlje poslovni storitvi. Klici med storitvami brez operaterja, naprave in javne poti ga ne uporabljajo. Gateway in poslovne storitve uporabljajo isti `JWT_SECRET`; preklic (`tokenVersion`) in stanje računa preverja samo gateway.

Tabele navajajo samo uspešen odgovor in napake, specifične za pot. Poleg njih povsod veljajo še 400, 500, 503, 504; 401 in 403, kadar pot ni `PUBLIC`; 422 `VALIDATION_ERROR`, kadar obstaja telo ali parameter.

Branje med storitvami (`GET` s klicateljem druge storitve) nikoli ne sproži nadaljnjega klica; s tem ni zank (npr. Machine → Inventory → Machine).

## 2. Napake

Telo napake: `message` je kratko angleško besedilo, UI preslika `code` v slovenščino.

```json
{ "code": "SALE_ID_CONFLICT", "message": "...", "traceId": "...", "details": [ { "field": "quantity", "issue": "must be >= 1" } ] }
```

`details` je samo pri `VALIDATION_ERROR`.

| HTTP | Kode | Kdaj |
|---|---|---|
| 400 | `BAD_REQUEST` | neberljiv JSON, napačen parameter ali UUID |
| 401 | `UNAUTHENTICATED` | manjka glava `Authorization`, notranji žeton ali ključ avtomata |
| 401 | `TOKEN_EXPIRED` | JWT je potekel (`exp` je v preteklosti) |
| 401 | `TOKEN_INVALID` | JWT ima neveljaven podpis ali obliko, nepodprt algoritem, manjkajoče zahtevane claime ali `sub`, ki se ne ujema z `X-Operator-Id`; gateway s to kodo označi tudi preklican žeton, neaktiven račun, `role`, ki se ne ujema z bazo; poslovne storitve zavrnejo manjkajoč ali neznan `role` |
| 401 | `INVALID_CREDENTIALS` | napačna prijava; enak odgovor za neznan e-naslov, napačno geslo in deaktiviran račun |
| 403 | `FORBIDDEN`, `MACHINE_KEY_MISMATCH`, `CALLER_NOT_ALLOWED` | napačna vloga; ključ druge naprave; klicatelj ni dovoljen za pot |
| 403 | `ROLE_FORBIDDEN` | vloga operaterja ne dovoli dejanja: `VIEWER` z metodo, ki ni `GET`, ali `VIEWER` na `/api/v1/operators*`; gateway in poslovne storitve to preverijo vsak zase |
| 404 | `MACHINE_NOT_FOUND`, `PRODUCT_NOT_FOUND`, `SLOT_NOT_FOUND`, `SALE_NOT_FOUND`, `ALERT_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `KEY_NOT_FOUND`, `CLOSING_NOT_FOUND`, `OPERATOR_NOT_FOUND`, `NOT_FOUND` | manjkajoč zapis; neznana pot |
| 409 | `SALE_ID_CONFLICT`, `MEASUREMENT_ID_CONFLICT`, `REFILL_ID_CONFLICT` | isti ID, drugačna vsebina |
| 409 | `MACHINE_CODE_TAKEN`, `CATEGORY_NAME_TAKEN`, `OPERATOR_EMAIL_TAKEN` | podvojena oznaka, ime kategorije ali e-naslov (tudi deaktiviranega operaterja) |
| 409 | `MACHINE_RETIRED`, `PRODUCT_ARCHIVED` | urejanje umaknjenega ali arhiviranega |
| 409 | `INVALID_STATE_TRANSITION`, `ALERT_NOT_ACTIVE`, `ALERT_TYPE_NOT_RESOLVABLE` | nedovoljen prehod stanja; potrditev razrešenega alarma; ročna razrešitev alarma `LOW_STOCK` ali `EXPIRING_SOON` |
| 409 | `SLOT_HAS_OTHER_BATCH`, `SLOT_NOT_EMPTY` | polnitev ali menjava izdelka v nepraznem predalu |
| 409 | `MACHINE_HAS_STOCK`, `CATEGORY_IN_USE`, `PRODUCT_HAS_OPEN_RECONCILIATION` | umik avtomata z zalogo; izbris kategorije z izdelki; arhivacija izdelka z odprto uskladitvijo |
| 409 | `KEY_LIMIT_REACHED` | avtomat ima že 3 aktivne ključe |
| 409 | `CLOSING_EXISTS`, `CLOSING_CONFIRMED`, `CLOSING_HAS_OPEN_RECONCILIATION` | zaključek za ta dan in obseg že obstaja; sprememba ali izbris potrjenega zaključka; potrditev z neusklajenimi prodajami |
| 409 | `OPERATOR_IS_SELF`, `OPERATOR_LAST_ACTIVE`, `OPERATOR_LAST_ADMIN` | deaktivacija ali ponastavitev gesla samega sebe (za geslo: `PUT /auth/password`); deaktivacija zadnjega aktivnega operaterja; degradacija ali deaktivacija zadnjega aktivnega `ADMIN` |
| 422 | `VALIDATION_ERROR`, `REFERENCE_NOT_FOUND`, `TIMESTAMP_OUT_OF_RANGE` | neveljavno polje; neznan avtomat, predal, izdelek ali kategorija; čas več kot 5 min v prihodnosti |
| 429 | `RATE_LIMITED` | javne poti in prijava (glava `Retry-After`) |
| 503 | `BROKER_UNAVAILABLE` | log-service ne dosegne RabbitMQ (`POST /logs`) |
| 500, 503, 504 | `INTERNAL_ERROR`, `DEPENDENCY_UNAVAILABLE`, `UPSTREAM_TIMEOUT` | napaka; odvisnost ne odgovarja (odjemalec ponovi); časovna omejitev gatewaya |

## 3. Dogodka

### 3.1 Prodaja (`SaleEvent`, lastnik Sales)

Vsa polja so obvezna. `saleId` ustvari simulator in ga hrani do potrjenega sprejema. `slotId` vsebuje `slotCode` predala. `paymentMethod`: `CASH`, `CARD`, `OTHER` (samo podatek). `quantity` 1–100. `slotId` je `slotCode` predala, 1–8 znakov. `currency` je tri velike črke (ISO 4217). Denar je nenegativen niz z največ 2 decimalkama.

```json
{"saleId":"6b1f0c2e-5a34-4d7e-9a10-2f6c1b7d8e01","machineId":"0d9c4a52-3b1e-4f6a-8c27-91e5a7b3d410","slotId":"A1","productId":"c3a8f7d4-12ab-4e55-b6c9-5d0e8a1f2b73","quantity":1,"unitPricePaid":"2.50","currency":"EUR","paymentMethod":"CARD","occurredAt":"2026-11-17T08:30:00Z"}
```

### 3.2 Meritev (`MeasurementIn`, lastnik Monitoring)

`machineId` mora ustrezati ključu avtomata. `doorState`: `OPEN`, `CLOSED`.

```json
{"measurementId":"9e2d7b30-8c41-4a6f-b5d2-0a3f6c8e1d92","machineId":"0d9c4a52-3b1e-4f6a-8c27-91e5a7b3d410","observedAt":"2026-11-17T08:30:00Z","temperatureC":"4.2","doorState":"CLOSED"}
```

## 4. Machine (Aleš)

| Metoda | Pot | Kdo kliče | Opomba | Odgovor |
|---|---|---|---|---|
| GET | `/machines` | OPERATOR, inventory, monitoring, frontend-api | filtri `status`, `bbox`, `q` | 200 |
| GET | `/machines/{id}` | kot zgoraj | | 200; 404 |
| POST | `/machines` | OPERATOR | ni idempotenten; vrne prvi `machineKey` enkrat | 201; 409 `MACHINE_CODE_TAKEN` |
| PUT | `/machines/{id}` | OPERATOR | idempotentna zamenjava | 200; 404, 409 `MACHINE_RETIRED` |
| PUT | `/machines/{id}/status` | OPERATOR | isto stanje: 200 brez spremembe | 200; 404, 409 `INVALID_STATE_TRANSITION`, `MACHINE_RETIRED` |
| DELETE | `/machines/{id}` | OPERATOR | logičen umik; prej `GET /v1/inventory/{machineId}`; umik prekliče vse ključe; ponovitev 204 brez preverjanja | 204; 404, 409 `MACHINE_HAS_STOCK`, 503 |
| GET | `/machines/{id}/keys` | OPERATOR | samo metapodatki, nikoli skrivnost | 200; 404 |
| POST | `/machines/{id}/keys` | OPERATOR | ni idempotenten; nov ključ, stari ostanejo veljavni; vrne `machineKey` enkrat | 201; 404, 409 `MACHINE_RETIRED`, `KEY_LIMIT_REACHED` |
| DELETE | `/machines/{id}/keys/{keyId}` | OPERATOR | preklic, takoj neveljaven; dovoljen tudi za zadnji ključ; ponovitev 204 | 204; 404 `KEY_NOT_FOUND` (`MACHINE_NOT_FOUND`, če avtomata ni) |
| POST | `/internal/machine-keys/verify` | gateway | telo `{machineKey}`, odgovor `{machineId, status}`; preklican ključ ali umaknjen avtomat: 401; samo interno | 200; 401 |

- `MachineCreate`: `code` (1–32), `name` (1–100), `address` (1–200), `latitude`, `longitude`, `slots[{slotCode, label?}]` (1–100 predalov; `slotCode` 1–8, `label` največ 40). Predali se po ustvarjanju ne spreminjajo. Odgovor `POST /machines` (201): `MachineOut` + `machineKey` in `keyId`; `machineKey` je vrnjen samo enkrat.
- `latitude` in `longitude` sta JSON števili (ne niza): zemljepisna širina -90 do 90, dolžina -180 do 180.
- `GET /machines` `bbox` = `minLon,minLat,maxLon,maxLat` (stopinje WGS84).
- `PUT /machines/{id}` spremeni `name`, `address`, `latitude`, `longitude`; `code` in predali se ne spremenijo.
- `PUT /machines/{id}/status` sprejme `ACTIVE` in `SERVICE`. Zahteva `RETIRED` vrne 409 `INVALID_STATE_TRANSITION`; umik je samo `DELETE /machines/{id}`.
- Telo `PUT /machines/{id}/status`: `status`, `reason?` (največ 200 znakov, brez kontrolnih znakov) in `serviceUntil?` (čas v prihodnosti, največ 90 dni naprej). `reason` in `serviceUntil` sta dovoljena samo s `SERVICE` (sicer 422); ponovni `SERVICE` ju zamenja (izpuščeno pomeni brez). `MachineOut` vrne `statusReason` in `serviceUntil` (oba `null`, kadar status ni `SERVICE`); prehod v `ACTIVE` ali umik ju počisti.
- `KeyIn`: `label?` (največ 60). `KeyOut`: `keyId`, `label`, `hint` (zadnji 4 znaki), `status` (`ACTIVE`, `REVOKED`), `createdAt`, `revokedAt?`. `KeyCreated` = `KeyOut` + `machineKey` (samo v odgovoru ustvarjanja).
- Menjava ključa: ustvari nov ključ, nastavi ga v simulatorju, prekliči starega. Aktivnih ključev je največ 3.
- Status: `ACTIVE`, `SERVICE`, `RETIRED` (končno); brez parametra `status` seznam vrne `ACTIVE` in `SERVICE`. Avtomat se umakne le, če je v Inventory vsaka količina 0 ali ni zapisov; zaloga se prej izprazni (`DELETE /inventory/{machineId}/{slot}`).

## 5. Monitoring (Aleš)

| Metoda | Pot | Kdo kliče | Opomba | Odgovor |
|---|---|---|---|---|
| POST | `/measurements` | MACHINE; gateway pot `/api/v1/device/measurements` | idempotentno po `measurementId`: ista vsebina 200 brez ponovne ocene | 201 / 200; 403 `MACHINE_KEY_MISMATCH`, 409 `MEASUREMENT_ID_CONFLICT`, 422 `TIMESTAMP_OUT_OF_RANGE` |
| GET | `/measurements/{machineId}` | OPERATOR, frontend-api | filtra `from`, `to` (največ 7 dni, privzeto 24 h) | 200; 404 |
| DELETE | `/measurements/{machineId}` | OPERATOR | čiščenje; obvezen `before`, starejši od 7 dni; alarmov ne briše; ponovitev 200 z `deleted: 0` | 200 `{deleted}`; 404, 422 |
| GET | `/monitoring/{machineId}/status` | OPERATOR, frontend-api | `reachability`: `ONLINE`, `OFFLINE`, `UNKNOWN`; zadnja meritev | 200; 404 |
| GET | `/alerts` | OPERATOR, frontend-api | filtri `machineId`, `status`, `acknowledged`, `type` | 200 |
| POST | `/alerts` | inventory; samo interno | idempotentno po `version` (ločeno za `LOW_STOCK` in `EXPIRING_SOON`): starejša ali enaka verzija 200 brez spremembe | 201 / 200; 403 `CALLER_NOT_ALLOWED` |
| PUT | `/alerts/{id}/acknowledgement` | OPERATOR | brez telesa; ponovitev 200 brez spremembe (ohrani prvo potrditev) | 200; 404 `ALERT_NOT_FOUND`, 409 `ALERT_NOT_ACTIVE` |
| PUT | `/alerts/{id}/resolution` | OPERATOR | ročna razrešitev samo za `TEMPERATURE_HIGH`, `DOOR_OPEN`, `OFFLINE`; ne zahteva potrditve; ponovitev na razrešenem 200 brez spremembe | 200; 404 `ALERT_NOT_FOUND`, 409 `ALERT_TYPE_NOT_RESOLVABLE` |
| GET | `/thresholds/{machineId}` | OPERATOR | brez shranjenih vrne privzete (`isDefault: true`) | 200; 404 |
| PUT | `/thresholds/{machineId}` | OPERATOR | idempotentna zamenjava; `resetTempC` mora biti manjši od `maxTempC` | 200; 404, 422 |
| DELETE | `/thresholds/{machineId}` | OPERATOR | ponastavi na privzete; ponovitev 204 | 204; 404 |

- Pragovi (privzeto): `maxTempC` 8.0, `resetTempC` 7.0, `consecutiveReadings` 2, `doorOpenMaxSeconds` 120, `noDataMaxSeconds` 300, `escalationMinutes` `null`.
- Eskalacija: `escalationMinutes` (`null` = izklopljeno, sicer 5 do 1440; v `PUT` manjkajoče polje pomeni `null`, drugače 422) določa, po koliko minutah Monitoring aktiven nepotrjen alarm eskalira z eno dodatno e-pošto (`[Vending] ESKALACIJA: …`) in nastavi `escalatedAt` alarma. E-pošta gre na naslove iz `ALERT_ESCALATION_EMAIL_TO`; če ni nastavljen, na `ALERT_EMAIL_TO`. Potrjen ali razrešen alarm se ne eskalira.
- Poročilo `POST /alerts`: `machineId`, `type` (`LOW_STOCK` ali `EXPIRING_SOON`), `version` (naraščajoče po avtomatu, neodvisno za vsak tip), `slots`. `LOW_STOCK`: `[{slotCode, productId, quantity, lowStockThreshold}]`. `EXPIRING_SOON`: `[{slotCode, productId, batchCode, expiryDate (yyyy-MM-dd), quantity}]`; `batchCode` 1 do 64 znakov. Prazen `slots` razreši alarm. Oba tipa razrešuje samo Inventory; prag opozorila `EXPIRY_WARNING_DAYS` (privzeto 2) je nastavitev Inventoryja.
- `ResolveIn`: `note?` (največ 500). Potrditev nima telesa; `acknowledgedBy` je `X-Operator-Id`.
- Alarm: `status` (`ACTIVE`, `RESOLVED`) in potrditev (`acknowledgedAt`, `acknowledgedBy`) sta ločena. Razrešitev: `resolvedAt`, `resolvedBy?`, `resolution` (`AUTO`, `MANUAL`), `resolutionNote?`. Če pogoj po ročni razrešitvi še traja, ga naslednja ocena odpre kot nov alarm. `notification` (`PENDING`, `SENT`, `FAILED`, `attempts`) kaže stanje e-pošte; napaka e-pošte alarma ne spremeni. Pravila odpiranja: [01 §6.2](01-arhitektura.md#62-alarmi).
- E-pošto alarmov pošlje Monitoring na naslove iz `ALERT_EMAIL_TO` (en ali več, ločenih z vejico; [01 §10](01-arhitektura.md#10-zagon-v-dockerju)).
- E-pošta `LOW_STOCK` vsebuje nazive izdelkov iz `GET /v1/products/{id}`; če Product ne odgovori, vsebuje `productId` in se ne zadrži. E-pošta `EXPIRING_SOON` vsebuje poleg naziva izdelka še serijo in rok.

- `POST /measurements`: gateway iz ključa naprave nastavi `X-Machine-Id`; `machineId` v telesu mora biti enak, sicer 403 `MACHINE_KEY_MISMATCH`. Neznan avtomat: 422 `REFERENCE_NOT_FOUND`.
- `GET /measurements/{machineId}` vrne seznam `{items, total, limit, offset}`, najstarejše najprej. Okno `from`–`to` je največ 7 dni; večje okno ali `from` po `to`: 422 `VALIDATION_ERROR`.
- `DELETE /measurements/{machineId}`: `before` je obvezen. Odgovor `deleted` je število izbrisanih meritev.
- `POST /alerts` (interno) vrne `outcome`: `OPENED` (201); `UPDATED`, `RESOLVED`, `IGNORED` (starejša ali enaka verzija) in `NO_CHANGE` (200).
- Dosegljivost: `ONLINE`, če zadnja meritev ni starejša od `noDataMaxSeconds`; `OFFLINE`, če je starejša; `UNKNOWN`, če meritve še ni.
- `PUT /alerts/{id}/acknowledgement` na razrešenem alarmu vrne 409 `ALERT_NOT_ACTIVE`; ponovitev na aktivnem alarmu vrne 200. `PUT /alerts/{id}/resolution` sprejme neobvezen `note` (največ 500 znakov).

## 6. Product (Nejc)

| Metoda | Pot | Kdo kliče | Opomba | Odgovor |
|---|---|---|---|---|
| GET | `/products` | OPERATOR, frontend-api, inventory, sales | filtri `q`, `categoryId`, `status` (privzeto `ACTIVE`) | 200 |
| GET | `/products/{id}` | kot zgoraj in monitoring | vrne tudi arhivirane | 200; 404 `PRODUCT_NOT_FOUND` |
| POST | `/products` | OPERATOR | ni idempotenten; brez `sku` (nazivi se lahko ponavljajo) | 201; 422 `REFERENCE_NOT_FOUND` (kategorija) |
| PUT | `/products/{id}` | OPERATOR | idempotentna zamenjava; cena ne spremeni zabeleženih prodaj | 200; 404, 409 `PRODUCT_ARCHIVED`, 422 `REFERENCE_NOT_FOUND` |
| DELETE | `/products/{id}` | OPERATOR | arhivacija; prej `GET /v1/sales?productId=&reconciliation=NEEDS_RECONCILIATION&limit=1`; ponovitev 204 brez preverjanja; sme arhivirati izdelek na zalogi ([01 §6.5](01-arhitektura.md#65-izdelek-in-kategorija)) | 204; 404, 409 `PRODUCT_HAS_OPEN_RECONCILIATION`, 503 |
| GET | `/categories` | OPERATOR, frontend-api | filter `q`; razvrščeno po imenu | 200 |
| GET | `/categories/{id}` | kot zgoraj | | 200; 404 `CATEGORY_NOT_FOUND` |
| POST | `/categories` | OPERATOR | ni idempotenten | 201; 409 `CATEGORY_NAME_TAKEN` |
| PUT | `/categories/{id}` | OPERATOR | idempotentna zamenjava | 200; 404, 409 `CATEGORY_NAME_TAKEN` |
| DELETE | `/categories/{id}` | OPERATOR | trajen izbris, samo če nanjo ne kaže noben izdelek (tudi arhiviran); ponovitev 404 | 204; 404, 409 `CATEGORY_IN_USE` |

- `CategoryIn`: `name` (1–60, enolično ne glede na velike in male črke), `description?` (največ 200). `CategoryOut`: `id`, `name`, `description`.
- `ProductIn`: `name` (1–100), `categoryId`, `referencePrice`, `currency` (v prototipu `EUR`), `weightGrams`, `allergens[]`, `imageUrl`. `ProductOut` vrne še `categoryName` in `status`.
- Vsa polja `ProductIn` so obvezna: `weightGrams` 1–100000, `allergens` največ 20 nizov (vsak 1–50 znakov, lahko prazen seznam), `imageUrl` URL do 500 znakov. Filter `q` išče po nazivu ne glede na velike in male črke; seznam je razvrščen po nazivu.

## 7. Inventory (Nejc)

Predal je `(machineId, slot)`, kjer je `slot` = `slotCode`. Prazen predal nima izdelka in ima količino 0; prag nizke zaloge se ohrani.

| Metoda | Pot | Kdo kliče | Opomba | Odgovor |
|---|---|---|---|---|
| GET | `/inventory/{machineId}` | OPERATOR, frontend-api, machine | zaloga po predalih; za klicatelja `machine` brez klica v Machine, neznan avtomat vrne prazen seznam | 200; 404 |
| GET | `/inventory/product/{productId}` | OPERATOR, frontend-api | avtomati z izdelkom | 200 |
| GET | `/inventory/{machineId}/{slot}` | OPERATOR, frontend-api, sales | | 200; 404 `SLOT_NOT_FOUND` |
| PUT | `/inventory/{machineId}/{slot}` | OPERATOR | idempotentno; količina vsaj 1; praznjenje je `DELETE` | 200; 404, 409 `SLOT_NOT_EMPTY`, `PRODUCT_ARCHIVED`, 422 `REFERENCE_NOT_FOUND` |
| PUT | `/inventory/{machineId}/{slot}/threshold` | OPERATOR | idempotentna zamenjava praga; nova ocena nizke zaloge | 200; 404 `SLOT_NOT_FOUND` |
| DELETE | `/inventory/{machineId}/{slot}` | OPERATOR | izprazni predal, zapiše `REMOVAL` z odstranjeno količino; že prazen: 204 brez premika | 204; 404 `SLOT_NOT_FOUND` |
| DELETE | `/inventory/expired` | OPERATOR | obvezen `machineId`; izprazni predale, katerih zaloga je potekla (pravilo: [01 §6.4](01-arhitektura.md#64-predal-in-polnitev)), po en `REMOVAL`; ponovitev 200 s praznim seznamom | 200; 404 `MACHINE_NOT_FOUND` |
| POST | `/inventory/{machineId}/{slot}/decrease` | sales; samo interno | idempotentno po `saleId`: isto telo 200 s shranjenim rezultatom | 201 / 200; 403, 404, 409 `SALE_ID_CONFLICT` |
| POST | `/inventory/refill` | OPERATOR | idempotentno po `refillId`: količina se ne podvoji | 201 / 200; 404, 409 `REFILL_ID_CONFLICT`, `SLOT_HAS_OTHER_BATCH`, `PRODUCT_ARCHIVED`, 422 |
| GET | `/inventory/movements` | OPERATOR | filtri `machineId`, `productId`, `type`, `from`, `to` | 200 |
| GET | `/inventory/refill-plan` | OPERATOR, frontend-api | plan polnjenja; filtra `machineId?` in `expiryWithinDays` (0–30, privzeto 2); predali brez razloga niso v seznamu | 200; 422 `VALIDATION_ERROR` |

- `SlotSet`: `productId`, `batchCode`, `expiryDate`, `quantity` (1–1000), `lowStockThreshold`. `ThresholdIn`: `lowStockThreshold` (0–1000); odgovor je predal. `RefillIn`: `refillId`, `machineId`, `slot`, `productId`, `batchCode`, `expiryDate`, `quantity`. `DecreaseIn`: `saleId`, `productId`, `quantity`. `ExpiredOut`: `removed[{slot, productId, batchCode, quantity}]`.
- `DecreaseOut`: `result` (`APPLIED`, `NEEDS_RECONCILIATION`), `reason?` (`PRODUCT_MISMATCH`, `INSUFFICIENT_STOCK`), `quantityAfter`. Pri neskladju je odgovor še vedno 201, zaloga se ne zmanjša, količina ni negativna ([01 §5.1](01-arhitektura.md#51-prodaja)).
- Predal v odgovoru: `machineId`, `slot`, `productId`, `batchCode` (največ 40 znakov), `expiryDate`, `quantity`, `lowStockThreshold`; pri praznem predalu so `productId`, `batchCode` in `expiryDate` `null`. Predal, ki še ni bil nastavljen, nima zapisa (404 `SLOT_NOT_FOUND`); `GET /inventory/{machineId}` vrne samo zapise, razvrščene po `slot`. `PRODUCT_MISMATCH` velja tudi za prazen predal in ima prednost pred `INSUFFICIENT_STOCK`.
- Premik (`type`): `SET`, `REFILL`, `REMOVAL`, `SALE`.
- `RefillPlanOut`: `items[{machineId, slot, productId, batchCode, expiryDate, quantity, lowStockThreshold, reasons[]}]`, `total`; razvrščeno po `machineId`, `slot`. `reasons` ⊂ `EMPTY` (predal brez izdelka), `LOW_STOCK` (`quantity <= lowStockThreshold`), `EXPIRING_SOON` (`expiryDate − danes ≤ expiryWithinDays`), `EXPIRED` (pravilo B4); `EXPIRING_SOON` in `EXPIRED` se izključujeta, predal brez zapisa (ni nastavljen) ni v planu.
- Nizka zaloga: predal z izdelkom in količino do praga (`quantity <= lowStockThreshold`) je v poročilu `POST /v1/alerts` (outbox). Vsaka sprememba seznama nizkih predalov (prodaja, polnitev, nastavitev, sprememba praga, praznjenje, odpis) zapiše novo verzijo; pošlje se zadnja, starejše Monitoring zavrne. Predal brez izdelka v poročilu ni.
- Kmalu potečen rok: predal z izdelkom, ki mu rok poteče v `EXPIRY_WARNING_DAYS` dneh (privzeto 2; `expiryDate − danes ≤ EXPIRY_WARNING_DAYS` po lokalnem datumu Europe/Ljubljana, potekla zaloga do praznjenja vključno), je v poročilu `POST /v1/alerts` s `type: EXPIRING_SOON` (isti outbox, ločena verzija). Seznam se preračuna ob vsaki spremembi zaloge in enkrat na dan ob 00:05 (Europe/Ljubljana) ter takoj po zagonu, ker nov dan spremeni seznam brez spremembe zaloge.
- Statične poti (`movements`, `refill`, `refill-plan`, `expired`, `product/...`) so registrirane pred potmi z `{machineId}`.

## 8. Sales (Aleš)

| Metoda | Pot | Kdo kliče | Opomba | Odgovor |
|---|---|---|---|---|
| POST | `/sales` | MACHINE; gateway pot `/api/v1/device/sales` | idempotentno po `saleId`: ista vsebina 200 z obstoječim rezultatom | 201 / 200; 403 `MACHINE_KEY_MISMATCH`, 409 `SALE_ID_CONFLICT`, 422 `REFERENCE_NOT_FOUND`, `TIMESTAMP_OUT_OF_RANGE`, 503 |
| GET | `/sales` | OPERATOR, frontend-api, product | filtri `machineId`, `productId`, `from`, `to`, `reconciliation` | 200 |
| GET | `/sales/{saleId}` | OPERATOR, frontend-api | vključuje stanje uskladitve | 200; 404 `SALE_NOT_FOUND` |
| GET | `/sales/stats` | OPERATOR, frontend-api | `from`, `to`, `top` (privzeto 5, največ 20) | 200 |
| GET | `/sales/stats/{machineId}` | OPERATOR, frontend-api | statistika avtomata | 200 |
| GET | `/sales/stats/daily` | OPERATOR, frontend-api | obvezna `from`, `to` (datuma UTC, oba vključena, največ 92 dni), `machineId?` | 200; 422 `VALIDATION_ERROR` |
| GET | `/sales/export` | OPERATOR, frontend-api | enaki parametri; `text/csv` (UTF-8), `Content-Disposition: attachment; filename="prodaja_<from>_<to>.csv"` | 200; 422 `VALIDATION_ERROR` |
| PUT | `/sales/{saleId}/reconciliation` | OPERATOR | `NEEDS_RECONCILIATION` → `RESOLVED`; isto telo na rešeni prodaji 200; drugo telo 409 | 200; 404 `SALE_NOT_FOUND`, 409 `INVALID_STATE_TRANSITION` |
| POST | `/sales/closings` | OPERATOR | ni idempotenten; ustvari `DRAFT` z izračunanimi vsotami; neznan `machineId` da `DRAFT` z ničelnimi vsotami (Sales ne kliče Machine) | 201; 409 `CLOSING_EXISTS`, 422 |
| GET | `/sales/closings` | OPERATOR, frontend-api | filtri `from`, `to` (datum), `machineId`, `status` | 200 |
| GET | `/sales/closings/{id}` | kot zgoraj | | 200; 404 `CLOSING_NOT_FOUND` |
| PUT | `/sales/closings/{id}` | OPERATOR | `DRAFT`: zamenja opombo in preračuna vsote; `status: CONFIRMED` potrdi; isto telo na potrjenem 200 | 200; 404 `CLOSING_NOT_FOUND`, 409 `CLOSING_CONFIRMED`, `CLOSING_HAS_OPEN_RECONCILIATION` |
| DELETE | `/sales/closings/{id}` | OPERATOR | trajen izbris samo `DRAFT`; ponovitev 404 | 204; 404 `CLOSING_NOT_FOUND`, 409 `CLOSING_CONFIRMED` |
| DELETE | `/sales/closings` | OPERATOR | obvezen `date`; izbriše vse `DRAFT` tega dne, potrjene preskoči; ponovitev 200 z `deleted: 0` | 200 `{deleted}`; 422 |

- Statične poti (`stats`, `export`, `closings`) so registrirane pred `/sales/{saleId}`.
- `X-Machine-Id` nastavi gateway iz ključa avtomata; `machineId` v telesu mora ustrezati (sicer 403, glej tabelo).
- Ob sprejemu Sales preveri izdelek in predal (neznan: 422). Če Product ali Inventory ne odgovori: 503, nič se ne shrani, simulator ponovi z istim `saleId`.
- Prodaja je nespremenljiva, spreminja se samo stanje uskladitve (`inventory.state`: `PENDING`, `APPLIED`, `NEEDS_RECONCILIATION`, `RESOLVED`). Edini ročni prehod: `NEEDS_RECONCILIATION` → `RESOLVED` (končno); iz `PENDING` in `APPLIED` je 409 `INVALID_STATE_TRANSITION`. Filter `reconciliation` sprejme ta štiri stanja.
- `SaleOut` = polja `SaleEvent` + `receivedAt` (čas sprejema v Sales), `inventory{state, reason?}` (`reason`: `PRODUCT_MISMATCH`, `INSUFFICIENT_STOCK`) in `reconciliation?`.
- `ReconciliationIn`: `resolution` (`ADJUSTED`: zaloga je bila popravljena v Inventory; `WRITTEN_OFF`: razlika se sprejme brez popravka), `note` (1–500). Sales zaloge ne spreminja. `reconciliation?` vsebuje `resolution`, `note`, `resolvedAt`, `resolvedBy`.
- Časovni filtri: pri prodajah in statistiki sta `from`/`to` `date-time` (pri prodajah `from` vključen, `to` izključen); pri zaključkih sta `from`/`to` datuma, oba vključena.
- Statistika avtomata (`GET /sales/stats/{machineId}`) brez prodaj vrne prazen `totals` in `topProducts`, zaključek za tak avtomat ima ničelne zneske; Sales ne kliče Machine.
- Dnevna serija (`/sales/stats/daily`): `days[{date, currency, salesCount, quantity, turnover}]` vsebuje vsak datum obdobja za vsako valuto v obdobju, dnevi brez prodaje imajo ničle; brez prodaj v obdobju je vsak datum enkrat z valuto `EUR`. `products[{date, productId, quantity, turnover}]` samo za dneve s prodajo.
- Izvoz (`/sales/export`) se pretaka po straneh (RFC 4180, glava `saleId,occurredAt,machineId,slotId,productId,quantity,unitPricePaid,currency,paymentMethod,inventoryState`); neveljavno obdobje je JSON napaka 422 pred prvim bajtom.
- `SalesStatsOut`: `totals[{currency, salesCount, quantity, turnover}]`, `topProducts[{productId, quantity, turnover}]`.
- Dnevni zaključek: `ClosingIn` (POST): `date` (UTC dan pred današnjim), `machineId?` (brez: vsi avtomati), `note?` (največ 500). `ClosingUpdate` (PUT): `note?`, `status` (`DRAFT` ali `CONFIRMED`). `ClosingOut`: `id`, `date`, `machineId?`, `status`, `note`, `totals[{currency, salesCount, quantity, turnover}]`, `openReconciliations`, `createdAt`, `createdBy`, `updatedAt`, `confirmedAt?`, `confirmedBy?`.
- En zaključek na par (`date`, `machineId`); vsote so posnetek prodaj z `occurredAt` v tem dnevu. Stanje: `DRAFT` → `CONFIRMED` (končno; potrditev zahteva `openReconciliations` = 0 in še zadnji preračun). Poznejša prodaja potrjenih vsot ne spremeni.

## 9. Gateway in Frontend API (Darko, Frontend)

Gateway ima lastno bazo samo za račune operaterjev; poslovnih zapisov nima. Izda žeton `accessToken` (JWT) in preverja podpis, rok, stanje računa ter `token_version`; poslovne storitve pri operaterskih zahtevah preverijo podpis, rok in identiteto. Prvi operater nastane ob prvem zagonu iz okolja, javne registracije ni. Vlogi: `ADMIN` sme vse; `VIEWER` sme samo `GET`, vsaka druga metoda vrne 403 `ROLE_FORBIDDEN` (izjemi: odjava in sprememba lastnega gesla). Upravljanje operaterjev (`/api/v1/operators*`) je samo za `ADMIN`. Prvi operater in računi, ustvarjeni pred uvedbo vlog, so `ADMIN`. V tabeli `OPERATOR` pomeni katerokoli vlogo. Vsak odsek pogleda ima `status` (`OK`, `STALE`, `UNAVAILABLE`) in `asOf`; odsek, ki ne odgovori, je `null` z `UNAVAILABLE`.

| Metoda | Pot | Kdo kliče | Opomba | Odgovor |
|---|---|---|---|---|
| POST | `/api/v1/auth/login` | PUBLIC | 5 neuspešnih poskusov v 15 min za par naslov IP + e-naslov, nato 429 | 200 `TokenOut`; 401 `INVALID_CREDENTIALS`, 429 |
| DELETE | `/api/v1/auth/session` | OPERATOR | odjava: prekliče vse žetone operaterja; ponovitev z istim žetonom 401 | 204 |
| GET | `/api/v1/auth/me` | OPERATOR | trenutni operater | 200 |
| PUT | `/api/v1/auth/password` | OPERATOR | menja lastno geslo, prekliče stare žetone in vrne nov; napačno trenutno geslo: 422 z `details` | 200 `TokenOut`; 422 |
| GET | `/api/v1/operators` | ADMIN | filter `status`; razvrščeno po e-naslovu | 200 |
| GET | `/api/v1/operators/{id}` | ADMIN | | 200; 404 `OPERATOR_NOT_FOUND` |
| POST | `/api/v1/operators` | ADMIN | ni idempotenten; brez `role` nastane `VIEWER` | 201; 409 `OPERATOR_EMAIL_TAKEN` |
| PUT | `/api/v1/operators/{id}` | ADMIN | idempotentna zamenjava `name`, `email`, `role?` (brez: vloga ostane); sprememba vloge prekliče žetone operaterja | 200; 404, 409 `OPERATOR_EMAIL_TAKEN`, `OPERATOR_LAST_ADMIN` |
| PUT | `/api/v1/operators/{id}/password` | ADMIN | ponastavi geslo drugemu operaterju (sebi: `PUT /auth/password`); cilj mora biti `ACTIVE`; zviša njegov `token_version`, zato njegovi obstoječi žetoni dobijo 401 | 204; 404 `OPERATOR_NOT_FOUND`, 409 `OPERATOR_IS_SELF`, 409 `INVALID_STATE_TRANSITION` (cilj ni `ACTIVE`), 422 |
| GET | `/api/v1/audit` | ADMIN | revizijska sled: filtri `operatorId?`, `from?` (vključen), `to?` (ni vključen), `limit` (1–200, privzeto 50), `offset`; najnovejše najprej | 200; 401, 403 `ROLE_FORBIDDEN`, 422 |
| DELETE | `/api/v1/operators/{id}` | ADMIN | logična deaktivacija in preklic žetonov; ponovitev 204 | 204; 404, 409 `OPERATOR_IS_SELF`, `OPERATOR_LAST_ACTIVE`, `OPERATOR_LAST_ADMIN` |
| GET | `/api/v1/public/machines` | PUBLIC | umaknjeni skriti; `SERVICE` nerazpoložljiv; `serviceUntil?` (predvideni konec servisa) samo pri `SERVICE` | 200; 429 |
| GET | `/api/v1/public/products` | PUBLIC | iskanje `q?` (največ 100 znakov) med aktivnimi izdelki, največ 20; `items[{productId, name, categoryName}]`, `total` | 200; 429, 503 |
| GET | `/api/v1/public/products/{id}/machines` | PUBLIC | aktivni avtomati z izdelkom na zalogi, brez potekle zaloge (B4), `SERVICE` in umaknjenih; `productId`, `status` (`OK`, `UNAVAILABLE`), `asOf`, `items[{machineId, name, address, latitude, longitude}]`; ob nedosegljivem Inventory ali Machine `UNAVAILABLE` z `items: null`, ne prazen seznam; brez količin, serij in prodaj | 200; 400, 429 |
| GET | `/api/v1/public/machines/{id}/availability` | PUBLIC | brez potekle zaloge in praznih predalov; predal: `slotCode`, `productId`, `productName` (iz Product; `null`, če Product ne odgovori); ob nedosegljivem Inventory `UNAVAILABLE`, ne prazen seznam | 200; 404, 429 |
| GET | `/api/v1/operator/dashboard` | OPERATOR | avtomati, aktivni alarmi, današnja prodaja | 200 |
| GET | `/api/v1/operator/machines/{id}/overview` | OPERATOR | avtomat, status, meritve, pragovi, alarmi, predali | 200; 404 |
| GET | `/api/v1/operator/events` | OPERATOR | tok `text/event-stream` (UI: `fetch` z žetonom); dogodki `alert`, `sale`, `degraded`, `heartbeat` | 200; 401, 429 `TOO_MANY_CONNECTIONS` |
| * | `/api/v1/machines` (z `/{id}/keys`), `/products`, `/categories`, `/inventory`, `/measurements`, `/monitoring`, `/alerts`, `/thresholds`, `/sales` (z `/closings`, `/stats/daily`, `/export`; izvoz se posreduje kot CSV z `Content-Disposition`) | OPERATOR | prehodno usmerjanje; veljajo pravila ciljne točke; `VIEWER` samo `GET` | kot cilj; 403 `ROLE_FORBIDDEN`; 504 |
| GET | `/health/live`, `/health/ready` | brez | `ready`: dosegljiva baza gatewaya | 200; 503 |

- `LoginIn`: `email` (največ 254), `password` (največ 128). `TokenOut`: `accessToken`, `tokenType` (`Bearer`), `expiresAt`. JWT uporablja HS256 in skupni `JWT_SECRET`; payload vsebuje `sub` (kanonični UUID operaterja), `name`, `email`, `role` (`ADMIN` ali `VIEWER`), `tokenVersion`, `iat` in `exp`. Žeton velja 8 ur; osvežitve ni. Žeton brez veljavnega `role` dobi 401 `TOKEN_INVALID`. Gateway preverja tudi `tokenVersion`, stanje računa in vlogo; vloga se ob vsaki zahtevi prebere iz baze in se mora ujemati s claimom. Poslovne storitve preverijo podpis, prisotnost `exp`, `iat`, `sub` in `role`, veljavnost `exp` in `role`, ujemanje `sub` z `X-Operator-Id` ter da `VIEWER` uporablja samo `GET`; preklica brez baze operaterjev ne preverjajo.
- `OperatorIn` (POST): `email` (največ 254, enolično ne glede na velike in male črke), `name` (1–100), `password` (12–128), `role?` (`ADMIN`, `VIEWER`; privzeto `VIEWER`). `OperatorUpdate` (PUT): `email`, `name`, `role?` (brez: ostane). `PasswordIn`: `currentPassword`, `newPassword` (12–128). `PasswordResetIn` (PUT `/operators/{id}/password`): `newPassword` (12–128).
- `OperatorOut`: `id`, `email`, `name`, `status` (`ACTIVE`, `DEACTIVATED`), `role`, `createdAt`, `deactivatedAt?`. Geslo ali njegov zgoščen zapis ni v nobenem odgovoru.
- Revizijska sled: vsaka ne-GET zahteva prijavljenega operaterja skozi gateway (prehod, `/operators*`, odjava, sprememba gesla), uspešna ali zavrnjena (tudi 403 `ROLE_FORBIDDEN`), zapiše `AuditEvent`: `id`, `occurredAt`, `operatorId`, `operatorEmail`, `method`, `path` (brez poizvedbe), `statusCode`, `traceId` (enak kot v odgovoru). Teles, glav, gesel, žetonov in ključev ne zapiše. Zapis teče po odgovoru; napaka zapisa zahteve ne podre (zabeleži se v dnevnik). Prijava, naprave in javne poti nimajo operaterja in se ne zapišejo.
- Operater: `ACTIVE` → `DEACTIVATED` (končno; e-naslov ostane zaseden). Deaktiviran operater se ne more prijaviti, njegovi žetoni so preklicani. Vsaj en aktiven operater in vsaj en aktiven `ADMIN` vedno ostaneta (409 `OPERATOR_LAST_ACTIVE`, `OPERATOR_LAST_ADMIN`).
- Sprotni dogodki (`GET /api/v1/operator/events`): gateway enkrat za vse odjemalce na 5 s (`EVENTS_POLL_MS`) povpraša Monitoring (alarmi) in Sales (nove prodaje po času prejema `receivedAt` med 200 najnovejšimi zapisi po času prodaje) ter pošlje samo spremembe; ob povezavi obstoječi alarmi ne sprožijo dogodkov. Dogodki: `alert` `{alertId, machineId, type, status, acknowledged}`, `sale` `{saleId, machineId, occurredAt}`, `degraded` `{service}` (storitev ne odgovori, poller nadaljuje), `heartbeat` vsakih 25 s (`EVENTS_HEARTBEAT_MS`). Poller teče samo ob vsaj enem odjemalcu. Največ 3 hkratne povezave na operaterja (četrta 429 `TOO_MANY_CONNECTIONS`); ob vsakem utripu gateway preveri račun in tok zapre ob preklicu ali izteku žetona, deaktivaciji, spremembi vloge ali neuspelem preverjanju računa.
- Javni odgovori ne vsebujejo prodaj, alarmov, pragov, meritev, količin, kod serij, ključev ali žetonov. Javni modeli (`PublicMachine`, `PublicAvailability`) so ločeni od internih; pogodbeni test preveri, da imajo samo naštete lastnosti.

## 10. Skupni artefakt

Specifikacije so `backend/<storitev>/openapi.yaml` (machine, monitoring, product, inventory, sales) in `backend/gateway/openapi.yaml`. Python storitve jo generirajo iz kode (FastAPI); `backend/export_openapi.py` jo iz tekočih zabojnikov zapiše v `openapi.yaml`. Java storitve (Machine, Monitoring, Sales) imajo `openapi.yaml` kot izvor in ga nespremenjenega strežejo na `/openapi.json`; `OpenApiContractTest` preveri, da se poti, `operationId` in kode odgovorov ujemajo s kodo. Vse storitve interno strežejo `/openapi.json`, CI z `export_openapi.py --check` preveri, da je enak `openapi.yaml`. Gateway je obraten: `backend/gateway/openapi.yaml` je izvor, po katerem gateway preverja zahteve, in je skupna pogodba za Web UI (tipi odjemalca so generirani iz nje, test v `frontend/` preveri ujemanje). `SaleEvent` in `MeasurementIn` sta komponenti specifikacij Sales, Monitoring in gatewaya (brez ločenih datotek); pogodbeni test preveri, da modeli gatewaya ustrezajo tem komponentam. Lastnik datoteke je lastnik komponente; spremembo pregledajo porabniki.

## 11. Pokritost metod (pogoj predmeta)

Vsaka komponenta ima vsaj dve lastni točki GET, POST, PUT in DELETE. Prehodno usmerjanje gatewaya in poti naprav (`/device/*`) se ne štejejo.

| Komponenta | GET | POST | PUT | DELETE |
|---|---|---|---|---|
| Machine | `/machines`, `/machines/{id}`, `/machines/{id}/keys` | `/machines`, `/machines/{id}/keys`, `/internal/machine-keys/verify` | `/machines/{id}`, `/machines/{id}/status` | `/machines/{id}`, `/machines/{id}/keys/{keyId}` |
| Monitoring | `/measurements/{machineId}`, `/monitoring/{machineId}/status`, `/alerts`, `/thresholds/{machineId}` | `/measurements`, `/alerts` | `/alerts/{id}/acknowledgement`, `/alerts/{id}/resolution`, `/thresholds/{machineId}` | `/thresholds/{machineId}`, `/measurements/{machineId}` |
| Product | `/products`, `/products/{id}`, `/categories`, `/categories/{id}` | `/products`, `/categories` | `/products/{id}`, `/categories/{id}` | `/products/{id}`, `/categories/{id}` |
| Inventory | `/inventory/{machineId}`, `/inventory/product/{productId}`, `/inventory/{machineId}/{slot}`, `/inventory/movements` | `/inventory/{machineId}/{slot}/decrease`, `/inventory/refill` | `/inventory/{machineId}/{slot}`, `/inventory/{machineId}/{slot}/threshold` | `/inventory/{machineId}/{slot}`, `/inventory/expired` |
| Sales | `/sales`, `/sales/{saleId}`, `/sales/stats`, `/sales/stats/{machineId}`, `/sales/stats/daily`, `/sales/export`, `/sales/closings`, `/sales/closings/{id}` | `/sales`, `/sales/closings` | `/sales/{saleId}/reconciliation`, `/sales/closings/{id}` | `/sales/closings/{id}`, `/sales/closings` |
| Gateway | `/auth/me`, `/operators`, `/operators/{id}`, `/audit`, `/public/machines`, `/public/machines/{id}/availability`, `/public/products`, `/public/products/{id}/machines`, `/operator/dashboard`, `/operator/machines/{id}/overview` | `/auth/login`, `/operators` | `/auth/password`, `/operators/{id}`, `/operators/{id}/password` | `/auth/session`, `/operators/{id}` |
| Log-service | `/logs/{datumOd}/{datumDo}` | `/logs` | — | `/logs` |

Log-service je izjema: ima natanko tri klice, ki jih predpisuje naloga (`POST`, `GET` in `DELETE /logs`), in nima PUT; podrobnosti v [§12](#12-beleženje-in-log-service). Monitorji ([§13](#13-heartbeat-in-monitorji-načrtovano)) so izjema, ker njihove klice predpisuje naloga, zato za njih pravilo o pokritosti ne velja.

## 12. Beleženje in log-service

Dnevniški zapisi vseh komponent potujejo prek RabbitMQ do log-service, ki jih shrani v svojo bazo. Pravila beleženja so v [01 §8](01-arhitektura.md#8-skupne-konvencije). Poti log-service nemajo predpone `/v1` (izjema, ki jo predpisuje naloga).

### 12.1 Sporočilo

Exchange `vending.logs` (tip topic, trajen) → vrsta `vending.logs.q` (trajna), vezava `logs.#`. Routing key je `logs.<service>.<level>` z malimi črkami, npr. `logs.sales-service.info`.

Telo je JSON v UTF-8 (primer):

```json
{"timestamp":"2026-12-15T16:26:04.797Z","level":"INFO","service":"sales-service","logger":"si.vending.sales.sales.SaleService","method":"POST","url":"http://sales-service:8000/v1/sales","correlationId":"3f2a9c1e-7b1d-4e2a-9f10-5a6b7c8d9e0f","message":"Prodaja zabeležena saleId=0b7e…","line":"2026-12-15 16:26:04,797 INFO http://sales-service:8000/v1/sales Correlation: 3f2a9c1e-7b1d-4e2a-9f10-5a6b7c8d9e0f [sales-service si.vending.sales.sales.SaleService] - Prodaja zabeležena saleId=0b7e…"}
```

| Polje | Pravilo |
|---|---|
| `timestamp` | ISO-8601 UTC s `Z` |
| `level` | `DEBUG`, `INFO`, `WARN` ali `ERROR` |
| `service` | ime komponente (`gateway`, `sales-service`, …) |
| `logger` | ime logerja; `null`, če ga ni |
| `method`, `url` | HTTP metoda in URL zahteve; `null` zunaj HTTP zahteve |
| `correlationId` | vrednost `X-Trace-Id` ([02 B7](02-razdelitev-dela.md#sprejete-odločitve)); `null`, če je ni |
| `message` | največ 4000 znakov; kontrolni znaki (`\r`, `\n` in drugi) se nadomestijo |
| `line` | ista vrstica, kot se izpiše na stdout (§12.2) |

AMQP lastnosti: `message_id` (UUID, enoličen za vsak zapis; log-service po njem deduplicira), `correlation_id` (= `correlationId`), `content_type` `application/json`, `delivery_mode` 2 (trajno), `app_id` (= `service`).

Nikoli v zapisu: `Authorization` (JWT), `X-Service-Token`, `X-Machine-Key`, gesla, telesa zahtev, e-poštni naslovi in poizvedbeni niz (query string).

### 12.2 Vrstica

Ena vrstica, čas UTC:

```
<YYYY-MM-DD HH:MM:SS,mmm> <LEVEL> <url> Correlation: <correlationId> [<service> <logger>] - <message>
```

Primer:

```
2026-12-15 16:26:04,797 INFO http://sales-service:8000/v1/sales Correlation: 3f2a9c1e-7b1d-4e2a-9f10-5a6b7c8d9e0f [sales-service si.vending.sales.sales.SaleService] - Prodaja zabeležena saleId=0b7e…
```

Manjkajoč URL ali korelacijski ID se izpiše kot `-`.

### 12.3 Izpad RabbitMQ

- Stdout dobi vsak zapis vedno; prenos v RabbitMQ teče v ozadju.
- Zahteve nikoli ne čakajo na broker. Nedosegljiv broker zahteve ne zavrne in je ne upočasni.
- Zapisi čakajo v pomnilniku, največ 10 000. Ob polni čakalni vrsti se novi zapisi zavržejo z enim opozorilom na stderr na minuto.
- Povezava se samodejno obnovi.

### 12.4 Spremenljivke okolja

| Spremenljivka | Prejme | Privzeto | Namen |
|---|---|---|---|
| `RABBITMQ_HOST` | vse komponente | — | gostitelj brokerja (`rabbitmq`) |
| `RABBITMQ_PORT` | vse komponente | — | vrata brokerja |
| `RABBITMQ_LOG_USER`, `RABBITMQ_LOG_PASSWORD` | komponente | — | uporabnik, ki sme samo objavljati na `vending.logs` |
| `RABBITMQ_LOG_CONSUMER_USER`, `RABBITMQ_LOG_CONSUMER_PASSWORD` | log-service | — | uporabnik, ki sme samo brati `vending.logs.q` |
| `LOG_AMQP_ENABLED` | komponente, simulator | `true` v Compose, `false` v enotskih testih in v simulatorju | vklop prenosa v RabbitMQ; stdout ostane |
| `LOG_LEVEL` | komponente | `INFO` | najnižja stopnja zapisa |
| `LOG_SERVICE_TOKEN` | log-service, klicatelji (skripte, demo) | — | notranji žeton za `/logs` |
| `LOG_DB_PASSWORD`, `LOG_DB_APP_PASSWORD` | log-service | — | geslo lastnika baze `log-db` (migracije) in izvajalne vloge `log_app` |

Vrednosti niso v repozitoriju; vzorec je v `.env.example`.

### 12.5 log-service API

Naslov: v Compose `http://log-service:8000`; na gostitelju `http://127.0.0.1:8090`. Vsi klici razen `/health/*` zahtevajo `X-Service-Token: <LOG_SERVICE_TOKEN>` (primerjava v konstantnem času); manjkajoč ali napačen žeton → 401 `UNAUTHENTICATED`. Napake so v obliki `{code, message, traceId}` ([§2](#2-napake)).

| Pot | Uspeh | Napake | Namen |
|---|---|---|---|
| `POST /logs` | 200 `{imported, duplicates, remaining}` | 401; 503 `BROKER_UNAVAILABLE` | prebere `vending.logs.q` (`basic_get`) do prazne vrste ali 10 000 sporočil na klic; shrani v bazo; potrdi (ack) šele po commitu |
| `GET /logs/{datumOd}/{datumDo}` | 200 `{items, total, limit, offset}` | 401; 422 `VALIDATION_ERROR` | iskanje zapisov |
| `DELETE /logs` | 204 | 401 | izbriše vse shranjene zapise |
| `GET /health/live`, `GET /health/ready` | 200 | 503, če baza ni dosegljiva | zdravje; brez žetona |

Pravila `POST /logs`:

- `message_id` je enoličen. Ponovna dostava istega zapisa se prišteje v `duplicates` in ne ustvari dvojnika.
- `remaining` je število sporočil, ki po klicu še čakajo v vrsti.
- Neveljavno sporočilo (ni JSON ali manjka polje) se shrani kot `level=UNKNOWN`, `service=unknown`, surovo besedilo v `message` (skrajšano) in se potrdi, da ne blokira vrste.

Parametri `GET /logs/{datumOd}/{datumDo}`:

| Parameter | Pravilo |
|---|---|
| `datumOd`, `datumDo` | `YYYY-MM-DD` (UTC), obe meji vključeni; `datumOd > datumDo` ali neveljaven datum → 422 `VALIDATION_ERROR` |
| `correlationId`, `service`, `level` | neobvezni filtri (točno ujemanje) |
| `limit` | privzeto 1000, največ 5000 |
| `offset` | privzeto 0 |

Razvrstitev: `timestamp`, nato `id`. `LogOut`: `id`, `messageId`, `timestamp`, `level`, `service`, `logger`, `method`, `url`, `correlationId`, `message`, `line`, `importedAt`.

Gateway izpostavi isto kot `/api/v1/logs…` samo za vlogo `ADMIN` (načrtovano, #201).

Primeri za zagovor (vrednost žetona vzemi iz `.env`, ne iz repozitorija):

```bash
export LOG_SERVICE_TOKEN=<vrednost iz .env>

# prevzem zapisov iz RabbitMQ v bazo
curl -s -X POST http://127.0.0.1:8090/logs -H "X-Service-Token: $LOG_SERVICE_TOKEN"

# zapisi enega dne za eno korelacijo
curl -s "http://127.0.0.1:8090/logs/2026-12-15/2026-12-15?correlationId=3f2a9c1e-7b1d-4e2a-9f10-5a6b7c8d9e0f&limit=100" -H "X-Service-Token: $LOG_SERVICE_TOKEN"

# brisanje vseh zapisov (pričakovano 204)
curl -s -o /dev/null -w "%{http_code}\n" -X DELETE http://127.0.0.1:8090/logs -H "X-Service-Token: $LOG_SERVICE_TOKEN"

# brez žetona: 401 UNAUTHENTICATED
curl -s http://127.0.0.1:8090/logs/2026-12-15/2026-12-15
```

## 13. Heartbeat in monitorji (načrtovano)

Vsaka komponenta (Machine, Monitoring, Sales, Product, Inventory, log-service in gateway) javlja, da deluje, trem monitorjem v oblaku: `status-monitor-ales` (Spring Boot), `status-monitor-nejc` (FastAPI) in `status-monitor-darko` (Express). Vsak član razvije svojega. Vsi trije imajo isto pogodbo, zato pošiljatelj ne loči med njimi. Poti nimajo predpone `/v1`, polja so v slovenščini, kot določa naloga. Monitorji niso del lokalnega Compose ([02 B13](02-razdelitev-dela.md#sprejete-odločitve)).

### 13.1 Klici

| Klic | Avtentikacija | Uspeh | Napake |
|---|---|---|---|
| `POST /heartbeats` | `X-Heartbeat-Key` | 201 `HeartbeatOut` | 401 `UNAUTHENTICATED`, 422 `VALIDATION_ERROR` |
| `GET /status` | javno | 200 `StatusList` | 503 |
| `GET /status/{imeStoritve}` | javno | 200 `StatusDetail` | 404 `SERVICE_NOT_FOUND` |
| `GET /heartbeats/{imeStoritve}?limit&offset` | javno | 200 `{items, total, limit, offset}` | 404 `SERVICE_NOT_FOUND`, 422 |
| `GET /health/live`, `GET /health/ready` | javno | 200 | `ready`: 503, če baza ni dosegljiva |
| `GET /docs`, `GET /openapi.json` | javno | Swagger UI in specifikacija | — |

Napake so v obliki `{code, message, traceId}` ([§2](#2-napake)).

### 13.2 Modeli

Telo `POST /heartbeats`:

```json
{ "imeStoritve": "sales-service", "status": "UP", "odzivniCasMs": 42 }
```

| Polje | Pravilo |
|---|---|
| `imeStoritve` | obvezno, `^[a-z0-9][a-z0-9-]{0,62}$` |
| `status` | obvezno, `UP` ali `DOWN` |
| `odzivniCasMs` | obvezno, celo število 0–600000 |

- `HeartbeatOut`: `id`, `imeStoritve`, `status`, `odzivniCasMs`, `prejetOb`. Čas `prejetOb` (UTC, ISO-8601 z `Z`) določi monitor, ne pošiljatelj.
- `StatusList`: `cas`, `pragSekund`, `storitve[]` z `imeStoritve`, `status`, `zadnjiHeartbeat`, `odzivniCasMs`; razvrščeno po imenu.
- `StatusDetail`: polja iz seznama ter `zadnjiJavljeniStatus`, `starostSekund` in `pragSekund`.
- Zgodovina: najnovejši najprej; `limit` 1–1000 (privzeto 100), `offset` ≥ 0 (privzeto 0). Elementi so heartbeati v obliki `HeartbeatOut`.

### 13.3 Stanje storitve

Storitev je `DOWN`, če velja karkoli od tega: heartbeata še ni bilo; zadnji je starejši od `DOWN_AFTER_SECONDS` (privzeto 90); zadnji javljeni status je `DOWN`. Sicer je `UP`. Stanje se izračuna ob branju.

Pričakovane storitve: `machine-service`, `monitoring-service`, `sales-service`, `product-service`, `inventory-service`, `log-service`, `gateway`. V `GET /status` so vedno vse, tudi če se še niso javile (`DOWN`, `zadnjiHeartbeat: null`). Podrobnosti zanje vrnejo 200, zgodovina prazen seznam. 404 velja samo za ime, ki ni pričakovano in nima heartbeatov.

### 13.4 Pravila pošiljatelja

- Vsakih `HEARTBEAT_INTERVAL_SECONDS` (privzeto 30 s) in takoj po zagonu izmeri čas poizvedbe `SELECT 1` v lastni bazi: uspeh je `UP`, napaka `DOWN`, trajanje je `odzivniCasMs`.
- Isto telo pošlje vsem nastavljenim monitorjem neodvisno, s časovno omejitvijo 10 s in brez ponavljanja; naslednji cikel je ponovitev.
- Nedosegljiv monitor nikoli ne vpliva na zahteve, zagon ali `/health/*` storitve.
- V dnevnik gre samo sprememba: WARN ob prvem neuspehu, INFO ob obnovi. Ključa ne zapiše.
- Naslov monitorja v oblaku mora biti `https`, ker gre ključ v glavi. Pošiljatelji javni naslov `http` preskočijo z enim opozorilom ob zagonu, brez naslova in ključa. `http` velja samo za lokalni monitor: `localhost`, `127.x`, `::1`, `host.docker.internal` in ime brez pike (npr. zabojnik v Compose).

### 13.5 Spremenljivke okolja

| Spremenljivka | Kje | Privzeto | Namen |
|---|---|---|---|
| `HEARTBEAT_URL_ALES`, `HEARTBEAT_URL_NEJC`, `HEARTBEAT_URL_DARKO` | pošiljatelji | prazno | osnovni naslov monitorja brez poti; prazno = pošiljanje na ta monitor izklopljeno |
| `HEARTBEAT_API_KEY` | pošiljatelji in monitorji | prazno | vrednost glave `X-Heartbeat-Key`; brez nje pošiljatelj ne pošilja, monitor se ne zažene |
| `HEARTBEAT_INTERVAL_SECONDS` | pošiljatelji | 30 | razmik med cikli v sekundah |
| `DOWN_AFTER_SECONDS` | monitorji | 90 | prag za `DOWN`; vrednost je v `pragSekund` |
| `VITE_HEARTBEAT_URL_ALES`, `VITE_HEARTBEAT_URL_NEJC`, `VITE_HEARTBEAT_URL_DARKO` | gradnja Web UI | iz `HEARTBEAT_URL_*` | naslovi monitorjev za stran »Stanje storitev« |

V `docker-compose.yml` so spremenljivke v skupnem bloku `x-heartbeat-env`. `HEARTBEAT_API_KEY` je samo v storitvah in monitorjih; Web UI ključa nikoli ne dobi, zato `VITE_*` spremenljivk za ključ ni. Vrednosti niso v repozitoriju; vzorec je v `.env.example`.

### 13.6 Primer

```bash
# javljanje monitorju (naslov in ključ sta v okolju, nista v dokumentu)
curl -sS -X POST "$HEARTBEAT_URL_ALES/heartbeats" \
  -H "X-Heartbeat-Key: $HEARTBEAT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"imeStoritve":"sales-service","status":"UP","odzivniCasMs":42}'

# stanje vseh storitev (javno)
curl -sS "$HEARTBEAT_URL_ALES/status"
```

Pravilen klic vrne 201 in `HeartbeatOut`; brez ključa ali z napačnim ključem 401.
