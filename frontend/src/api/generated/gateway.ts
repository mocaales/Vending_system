export interface paths {
    "/api/v1/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Prijava operaterja */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["LoginIn"];
                };
            };
            responses: {
                /** @description Uspešna prijava */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["TokenOut"];
                    };
                };
                /** @description Napačni podatki */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Preveč poskusov */
                429: {
                    headers: {
                        "Retry-After"?: number;
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Trenutni operater */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Podatki operaterja */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["OperatorOut"];
                    };
                };
                /** @description Ni prijavljen ali žeton ni veljaven (UNAUTHENTICATED, TOKEN_EXPIRED, TOKEN_INVALID) */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Sprememba lastnega gesla */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["PasswordIn"];
                };
            };
            responses: {
                /** @description Nov žeton po spremembi gesla */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["TokenOut"];
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Napačno trenutno geslo */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Odjava (preklic vseh žetonov) */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Odjava uspešna */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operators": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Seznam operaterjev
         * @description Razvrščeno po e-naslovu.
         */
        get: {
            parameters: {
                query?: {
                    status?: "ACTIVE" | "DEACTIVATED";
                    limit?: number;
                    offset?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Seznam operaterjev */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PageOperators"];
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        /** Ustvari operaterja */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["OperatorIn"];
                };
            };
            responses: {
                /** @description Operater ustvarjen */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["OperatorOut"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description E-naslov je zaseden */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Napačni podatki */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operators/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Podatki operaterja */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Operater */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["OperatorOut"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Operater ni najden */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        /** Posodobi operaterja */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["OperatorUpdate"];
                };
            };
            responses: {
                /** @description Posodobljen operater */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["OperatorOut"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Operater ni najden */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description E-naslov zaseden (OPERATOR_EMAIL_TAKEN) ali degradacija zadnjega aktivnega ADMIN (OPERATOR_LAST_ADMIN) */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        post?: never;
        /** Deaktiviraj operaterja */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Deaktiviran */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Operater ni najden */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Ni mogoče deaktivirati (OPERATOR_IS_SELF, OPERATOR_LAST_ACTIVE, OPERATOR_LAST_ADMIN) */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operators/{id}/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Ponastavi geslo drugemu operaterju */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["PasswordResetIn"];
                };
            };
            responses: {
                /** @description Geslo ponastavljeno */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Operater ni najden */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Ni mogoče ponastaviti */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Napačni podatki */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/audit": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Revizijska sled dejanj operaterjev
         * @description Vsaka ne-GET zahteva prijavljenega operaterja (prehod, operaterji, seja, geslo), uspešna ali zavrnjena. Najnovejše najprej; `from` je vključen, `to` ni. Samo ADMIN.
         */
        get: {
            parameters: {
                query?: {
                    operatorId?: string;
                    from?: string;
                    to?: string;
                    limit?: number;
                    offset?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Dogodki revizijske sledi */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PageAuditEvents"];
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Napačen parameter (VALIDATION_ERROR), npr. limit nad 200 */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/logs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Uvoz logov iz vrste v log-service (samo ADMIN)
         * @description Prehod do `POST /logs` v log-service. Timeout 30 s. Uporablja `X-Service-Token` in posreduje `X-Trace-Id`. Dostop samo ADMIN.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Rezultat uvoza */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            [key: string]: unknown;
                        };
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Log-service ni dosegljiv */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Log-service ni odgovoril */
                504: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        /** Brisanje vseh logov v log-service (samo ADMIN) */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Logi so izbrisani */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Log-service ni dosegljiv */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/logs/{from}/{to}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Logi v obdobju iz log-service (samo ADMIN)
         * @description Prehod do `GET /logs/{from}/{to}` v log-service. Query parametri (npr. `correlationId`, `service`, `level`, `limit`, `offset`) se posredujejo naprej. Timeout 5 s.
         */
        get: {
            parameters: {
                query?: {
                    /** @description Samo zapisi z enakim correlation ID (X-Trace-Id). */
                    correlationId?: string;
                    /** @description Samo zapisi komponente, npr. `gateway` ali `sales-service`. */
                    service?: string;
                    /** @description Samo zapisi stopnje, npr. `INFO` ali `ERROR`. */
                    level?: string;
                    limit?: number;
                    offset?: number;
                };
                header?: never;
                path: {
                    /** @description Datum v obliki YYYY-MM-DD (validira gateway v routerju). */
                    from: string;
                    /** @description Datum v obliki YYYY-MM-DD (validira gateway v routerju). */
                    to: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Dogodki beleženja */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            [key: string]: unknown;
                        };
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Vloga ni ADMIN (ROLE_FORBIDDEN) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Neveljaven datum ali parameter (npr. limit nad 5000) */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Log-service ni dosegljiv */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/machines": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Javni seznam avtomatov
         * @description Vsi neumaknjeni avtomati (največ 2000), brez strani.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Seznam avtomatov (brez RETIRED) */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PublicMachineList"];
                    };
                };
                /** @description Preveč zahtev */
                429: {
                    headers: {
                        "Retry-After"?: number;
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/machines/{id}/availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Razpoložljivost avtomata */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Razpoložljivi predali (brez potekle in prazne zaloge) */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PublicAvailability"];
                    };
                };
                /** @description Avtomat ni najden */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Preveč zahtev */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Javno iskanje izdelkov
         * @description Aktivni izdelki (največ 20) za iskanje na zemljevidu, samo javna polja.
         */
        get: {
            parameters: {
                query?: {
                    /** @description Del naziva izdelka. */
                    q?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Najdeni aktivni izdelki */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PublicProductList"];
                    };
                };
                /** @description Preveč zahtev */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description DEPENDENCY_UNAVAILABLE (Product ne odgovori) */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/public/products/{id}/machines": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Avtomati, kjer je izdelek na voljo
         * @description Aktivni avtomati, v katerih je izdelek na zalogi; brez potekle zaloge (B4), avtomatov v SERVICE in umaknjenih. Brez količin, serij in prodaj. Ob nedosegljivem Inventory ali Machine je status UNAVAILABLE in items null.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Avtomati z izdelkom */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PublicProductMachines"];
                    };
                };
                /** @description id ni UUID */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Preveč zahtev */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operator/dashboard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Nadzorna plošča */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Sestavljeni pogled — avtomati, aktivni alarmi, današnja prodaja */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DashboardOut"];
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operator/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sprotni dogodki (SSE)
         * @description Tok `text/event-stream`. Overitev z `Authorization: Bearer`, zato UI uporabi `fetch` z žetonom
         *     in ne `EventSource`. Gateway enkrat za vse odjemalce na 5 s (`EVENTS_POLL_MS`) povpraša
         *     Monitoring in Sales; poller teče samo, dokler je povezan vsaj en odjemalec. Ob povezavi
         *     obstoječi alarmi ne sprožijo dogodkov, pošljejo se samo spremembe.
         *
         *     Dogodki (vrstica `event:`, vsebina `data:` je JSON):
         *     - `alert` `{alertId, machineId, type, status, acknowledged}` za nov alarm ali spremembo
         *       `status` ali `acknowledged`;
         *     - `sale` `{saleId, machineId, occurredAt}` za novo prodajo;
         *     - `degraded` `{service}` (`monitoring` ali `sales`), ko storitev ne odgovori; poller nadaljuje;
         *     - `heartbeat` `{ts}` vsakih 25 s (`EVENTS_HEARTBEAT_MS`); ob vsakem utripu gateway preveri
         *       račun in zapre tok ob preklicu žetona (`token_version`), deaktivaciji, spremembi vloge
         *       ali neuspelem preverjanju. Tok se zapre tudi ob izteku žetona.
         *
         *     Največ 3 hkratne povezave na operaterja, četrta dobi 429 `TOO_MANY_CONNECTIONS`.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Odprt tok dogodkov */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "text/event-stream": string;
                    };
                };
                /** @description Ni prijavljen ali žeton preklican */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Operater ima že 3 odprte povezave */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/operator/machines/{id}/overview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Pregled avtomata */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Avtomat, monitoring, pragovi, alarmi, zaloga */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["MachineOverviewOut"];
                    };
                };
                /** @description Ni prijavljen */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Avtomat ni najden */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/device/sales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sprejme prodajni dogodek od simulatorja */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["SaleEvent"];
                };
            };
            responses: {
                /** @description Podvojena prodaja (isti saleId) */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Prodaja sprejeta */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Neveljaven ključ avtomata */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Ključ ne ustreza machineId v telesu */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/device/measurements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sprejme meritev od simulatorja */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["MeasurementIn"];
                };
            };
            responses: {
                /** @description Podvojena meritev (isti measurementId) */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Meritev sprejeta */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Neveljaven ključ avtomata */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
                /** @description Ključ ne ustreza machineId v telesu */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ApiError"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/machines": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Machine Service: GET /v1/machines
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * → Machine Service: POST /v1/machines
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/machines/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Machine Service: GET /v1/machines/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Machine Service: PUT /v1/machines/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        /**
         * → Machine Service: DELETE /v1/machines/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/machines/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * → Machine Service: PUT /v1/machines/{id}/status
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/machines/{id}/keys": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Machine Service: GET /v1/machines/{id}/keys
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * → Machine Service: POST /v1/machines/{id}/keys
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/machines/{id}/keys/{keyId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * → Machine Service: DELETE /v1/machines/{id}/keys/{keyId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/machine-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                    keyId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/measurements/{machineId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Monitoring Service: GET /v1/measurements/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        /**
         * → Monitoring Service: DELETE /v1/measurements/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/monitoring/{machineId}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Monitoring Service: GET /v1/monitoring/{machineId}/status
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/alerts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Monitoring Service: GET /v1/alerts
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/alerts/{id}/acknowledgement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * → Monitoring Service: PUT /v1/alerts/{id}/acknowledgement
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/alerts/{id}/resolution": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * → Monitoring Service: PUT /v1/alerts/{id}/resolution
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/thresholds/{machineId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Monitoring Service: GET /v1/thresholds/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Monitoring Service: PUT /v1/thresholds/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        /**
         * → Monitoring Service: DELETE /v1/thresholds/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/monitoring-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Product Service: GET /v1/products
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * → Product Service: POST /v1/products
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Product Service: GET /v1/products/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Product Service: PUT /v1/products/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        /**
         * → Product Service: DELETE /v1/products/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/categories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Product Service: GET /v1/categories
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * → Product Service: POST /v1/categories
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/categories/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Product Service: GET /v1/categories/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Product Service: PUT /v1/categories/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        /**
         * → Product Service: DELETE /v1/categories/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/product-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/movements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Inventory Service: GET /v1/inventory/movements
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/refill-plan": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Inventory Service: GET /v1/inventory/refill-plan
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/refill": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * → Inventory Service: POST /v1/inventory/refill
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/expired": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * → Inventory Service: DELETE /v1/inventory/expired
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/product/{productId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Inventory Service: GET /v1/inventory/product/{productId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    productId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/{machineId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Inventory Service: GET /v1/inventory/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/{machineId}/{slot}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Inventory Service: GET /v1/inventory/{machineId}/{slot}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                    slot: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Inventory Service: PUT /v1/inventory/{machineId}/{slot}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                    slot: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        /**
         * → Inventory Service: DELETE /v1/inventory/{machineId}/{slot}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                    slot: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/inventory/{machineId}/{slot}/threshold": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * → Inventory Service: PUT /v1/inventory/{machineId}/{slot}/threshold
         * @description Prehodna pot. Telo, parametri in odgovori po backend/inventory-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                    slot: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/stats
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/stats/daily": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/stats/daily
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/export
         * @description Prehodna pot. Parametri in napake po backend/sales-service/openapi.yaml. Uspešen odgovor je CSV, ki se posreduje brez spremembe vključno z Content-Disposition.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description CSV izvoz prodaj */
                200: {
                    headers: {
                        /** @description attachment; filename=... (ime datoteke iz Sales Service) */
                        "Content-Disposition"?: string;
                        [name: string]: unknown;
                    };
                    content: {
                        "text/csv": string;
                    };
                };
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/stats/{machineId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/stats/{machineId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    machineId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/closings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/closings
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        /**
         * → Sales Service: POST /v1/sales/closings
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Sales Service: DELETE /v1/sales/closings
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/closings/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/closings/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        /**
         * → Sales Service: PUT /v1/sales/closings/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        /**
         * → Sales Service: DELETE /v1/sales/closings/{id}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/{saleId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * → Sales Service: GET /v1/sales/{saleId}
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    saleId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/sales/{saleId}/reconciliation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * → Sales Service: PUT /v1/sales/{saleId}/reconciliation
         * @description Prehodna pot. Telo, parametri in odgovori po backend/sales-service/openapi.yaml.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    saleId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description kot ciljna storitev; 403 ROLE_FORBIDDEN za VIEWER; 504 UPSTREAM_TIMEOUT */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        ApiError: {
            code: string;
            message: string;
            traceId: string;
            details?: {
                field?: string;
                issue?: string;
            }[];
        };
        LoginIn: {
            /** Format: email */
            email: string;
            password: string;
        };
        TokenOut: {
            accessToken: string;
            /** @enum {string} */
            tokenType: "Bearer";
            /** Format: date-time */
            expiresAt: string;
        };
        /**
         * @description ADMIN: vse operacije. VIEWER: samo branje (GET).
         * @enum {string}
         */
        OperatorRole: "ADMIN" | "VIEWER";
        OperatorOut: {
            /** Format: uuid */
            id: string;
            /** Format: email */
            email: string;
            name: string;
            /** @enum {string} */
            status: "ACTIVE" | "DEACTIVATED";
            role: components["schemas"]["OperatorRole"];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            deactivatedAt?: string | null;
        };
        OperatorIn: {
            /** Format: email */
            email: string;
            name: string;
            password: string;
            /** @description Neobvezno; privzeto VIEWER (najmanjše pravice). */
            role?: components["schemas"]["OperatorRole"];
        };
        OperatorUpdate: {
            /** Format: email */
            email: string;
            name: string;
            /** @description Neobvezno; brez vrednosti vloga ostane. Sprememba prekliče žetone operaterja. */
            role?: components["schemas"]["OperatorRole"];
        };
        PasswordIn: {
            currentPassword: string;
            newPassword: string;
        };
        PasswordResetIn: {
            newPassword: string;
        };
        PageOperators: {
            items: components["schemas"]["OperatorOut"][];
            total: number;
            limit: number;
            offset: number;
        };
        /** @description Ena ne-GET zahteva operaterja (#158); brez teles, glav, gesel, žetonov in ključev. */
        AuditEvent: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            occurredAt: string;
            /** Format: uuid */
            operatorId: string;
            operatorEmail: string;
            /** @enum {string} */
            method: "POST" | "PUT" | "PATCH" | "DELETE";
            /** @description Pot zahteve brez poizvedbe, npr. /api/v1/products. */
            path: string;
            /** @description Status odgovora, tudi zavrnjene zahteve (npr. 403, 409). */
            statusCode: number;
            traceId: string | null;
        };
        PageAuditEvents: {
            items: components["schemas"]["AuditEvent"][];
            total: number;
            limit: number;
            offset: number;
        };
        PublicMachine: {
            /** Format: uuid */
            id: string;
            name: string;
            address: string;
            latitude: number;
            longitude: number;
            available: boolean;
            /**
             * Format: date-time
             * @description Predvideni konec servisa; samo pri avtomatu v SERVICE (če je znan).
             */
            serviceUntil?: string;
        };
        PublicMachineList: {
            items: components["schemas"]["PublicMachine"][];
            total: number;
        };
        PublicSlot: {
            slotCode: string;
            /** Format: uuid */
            productId: string;
            /** @description Naziv iz Product; null, če Product ne odgovori. */
            productName: string | null;
        };
        PublicProduct: {
            /** Format: uuid */
            productId: string;
            name: string;
            categoryName: string;
        };
        PublicProductList: {
            items: components["schemas"]["PublicProduct"][];
            total: number;
        };
        PublicProductMachine: {
            /** Format: uuid */
            machineId: string;
            name: string;
            address: string;
            latitude: number;
            longitude: number;
        };
        PublicProductMachines: {
            /** Format: uuid */
            productId: string;
            /** @enum {string} */
            status: "OK" | "UNAVAILABLE";
            /** Format: date-time */
            asOf: string;
            /** @description Aktivni avtomati z izdelkom na zalogi (brez potekle); null pri UNAVAILABLE. */
            items: components["schemas"]["PublicProductMachine"][] | null;
        };
        PublicAvailability: {
            /** Format: uuid */
            machineId: string;
            /** @enum {string} */
            status: "OK" | "UNAVAILABLE";
            /** Format: date-time */
            asOf: string;
            slots?: components["schemas"]["PublicSlot"][] | null;
        };
        /** @description STALE returns last known data and its original asOf, up to VIEW_STALE_MAX_SECONDS (default 300 seconds). UNAVAILABLE returns null data. */
        Section: {
            /** @enum {string} */
            status: "OK" | "STALE" | "UNAVAILABLE";
            /** Format: date-time */
            asOf: string;
            data: Record<string, never> | null;
        };
        DashboardOut: {
            machines: components["schemas"]["Section"];
            alarms: components["schemas"]["Section"];
            sales: components["schemas"]["Section"];
        };
        MachineOverviewOut: {
            machine: components["schemas"]["Section"];
            monitoring: components["schemas"]["Section"];
            measurements: components["schemas"]["Section"];
            thresholds: components["schemas"]["Section"];
            alarms: components["schemas"]["Section"];
            inventory: components["schemas"]["Section"];
        };
        SaleEvent: {
            /** Format: uuid */
            saleId: string;
            /** Format: uuid */
            machineId: string;
            slotId: string;
            /** Format: uuid */
            productId: string;
            quantity: number;
            unitPricePaid: string;
            currency: string;
            /** @enum {string} */
            paymentMethod: "CASH" | "CARD" | "OTHER";
            /** Format: date-time */
            occurredAt: string;
        };
        MeasurementIn: {
            /** Format: uuid */
            measurementId: string;
            /** Format: uuid */
            machineId: string;
            /** Format: date-time */
            observedAt: string;
            temperatureC: string;
            /** @enum {string} */
            doorState: "OPEN" | "CLOSED";
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
