export interface paths {
    "/v1/machines": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List machines
         * @description Without `status`, returns `ACTIVE` and `SERVICE` machines. Retired machines are
         *     returned only with `status=RETIRED`.
         */
        get: operations["listMachines"];
        put?: never;
        /**
         * Create a machine
         * @description Not idempotent. The new machine is `ACTIVE`. The first machine key is issued and its
         *     secret `machineKey` is returned only in this response.
         */
        post: operations["createMachine"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/machines/{id}": {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        /** Get a machine */
        get: operations["getMachine"];
        /**
         * Replace machine details
         * @description Idempotent replacement of the editable fields. `code` and `slots` do not change after creation.
         */
        put: operations["updateMachine"];
        post?: never;
        /**
         * Retire a machine
         * @description Logical retirement (status `RETIRED`, terminal). Before retiring, the service calls
         *     `GET /v1/inventory/{machineId}` and refuses while any quantity is above 0.
         *     Retirement revokes all keys of the machine. Repeating the call returns 204 without
         *     re-checking. If Inventory does not answer, the machine stays unchanged and the
         *     response is 503.
         */
        delete: operations["retireMachine"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/machines/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Change administrative status
         * @description `ACTIVE` and `SERVICE` switch freely. Setting the current status returns 200 without
         *     change. A retired machine returns 409 `MACHINE_RETIRED`. Requesting `RETIRED` here is
         *     `INVALID_STATE_TRANSITION`; use `DELETE /v1/machines/{id}`.
         *
         *     `reason` and `serviceUntil` are allowed only with `SERVICE` (otherwise 422). Setting
         *     `SERVICE` again on a machine already in service replaces both (PUT semantics: omitted
         *     means none). Changing to `ACTIVE` or retiring clears them.
         */
        put: operations["setMachineStatus"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/machines/{id}/keys": {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        /**
         * List keys of a machine
         * @description Metadata only; the secret is never returned. Includes revoked keys.
         */
        get: operations["listMachineKeys"];
        put?: never;
        /**
         * Issue a new key
         * @description Not idempotent. Existing keys stay valid. A machine has at most 3 active keys.
         *     `machineKey` is returned only in this response. Key rotation: create a new key,
         *     configure it in the simulator, then revoke the old one.
         */
        post: operations["createMachineKey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/machines/{id}/keys/{keyId}": {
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
         * Revoke a key
         * @description Takes effect immediately; allowed for the last active key. Repeating the call returns 204.
         */
        delete: operations["revokeMachineKey"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/internal/machine-keys/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Verify a machine key (internal)
         * @description Internal, gateway only; never routed to external clients. Returns the machine of an
         *     active key. A revoked or unknown key, or a retired machine, returns 401
         *     `UNAUTHENTICATED`.
         */
        post: operations["verifyMachineKey"];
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
        Error: {
            /**
             * @description Machine-readable code, for example `MACHINE_CODE_TAKEN`.
             * @example MACHINE_CODE_TAKEN
             */
            code: string;
            /** @description Short English text; the UI maps `code` to Slovenian. */
            message: string;
            traceId: string;
            /** @description Only for `VALIDATION_ERROR`. */
            details?: components["schemas"]["ValidationErrorDetail"][];
        };
        ValidationErrorDetail: {
            /** @example latitude */
            field: string;
            /** @example must be <= 90 */
            issue: string;
        };
        /**
         * @description `RETIRED` is terminal.
         * @enum {string}
         */
        MachineStatus: "ACTIVE" | "SERVICE" | "RETIRED";
        SlotIn: {
            /** @example A1 */
            slotCode: string;
            label?: string;
        };
        SlotOut: {
            slotCode: string;
            label?: string | null;
        };
        MachineCreate: {
            code: string;
            name: string;
            address: string;
            latitude: number;
            longitude: number;
            /** @description Slots do not change after creation; `slotCode` values must be unique within the machine. */
            slots: components["schemas"]["SlotIn"][];
        };
        MachineUpdate: {
            name: string;
            address: string;
            latitude: number;
            longitude: number;
        };
        MachineStatusIn: {
            status: components["schemas"]["MachineStatus"];
            /** @description Why the machine is in service. Only with `SERVICE`; blank counts as none. */
            reason?: string;
            /**
             * Format: date-time
             * @description Planned end of the service; in the future, at most 90 days ahead. Only with `SERVICE`.
             */
            serviceUntil?: string;
        };
        MachineOut: {
            /** Format: uuid */
            id: string;
            code: string;
            name: string;
            address: string;
            latitude: number;
            longitude: number;
            status: components["schemas"]["MachineStatus"];
            /** @description Null unless `SERVICE`. */
            statusReason: string | null;
            /**
             * Format: date-time
             * @description Null unless `SERVICE`.
             */
            serviceUntil: string | null;
            slots: components["schemas"]["SlotOut"][];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        /** @description `MachineOut` plus the first key; `machineKey` appears only in this response. */
        MachineCreated: components["schemas"]["MachineOut"] & {
            /** @description Secret; shown once. */
            machineKey: string;
            /** Format: uuid */
            keyId: string;
        };
        MachineList: {
            items: components["schemas"]["MachineOut"][];
            total: number;
            limit: number;
            offset: number;
        };
        /** @enum {string} */
        KeyStatus: "ACTIVE" | "REVOKED";
        KeyIn: {
            label?: string;
        };
        KeyOut: {
            /** Format: uuid */
            keyId: string;
            label?: string | null;
            /** @description Last 4 characters of the key. */
            hint: string;
            status: components["schemas"]["KeyStatus"];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            revokedAt?: string | null;
        };
        /** @description `KeyOut` plus the secret `machineKey`, returned only when the key is created. */
        KeyCreated: components["schemas"]["KeyOut"] & {
            /** @description Secret; shown once. */
            machineKey: string;
        };
        KeyList: {
            items: components["schemas"]["KeyOut"][];
        };
        MachineKeyVerifyIn: {
            machineKey: string;
        };
        MachineKeyVerifyOut: {
            /** Format: uuid */
            machineId: string;
            status: components["schemas"]["MachineStatus"];
        };
    };
    responses: {
        /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
        BadRequest: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `UNAUTHENTICATED`: missing or invalid credentials; `TOKEN_EXPIRED`: expired operator JWT; `TOKEN_INVALID`: invalid operator JWT, including a missing or unknown `role` claim. */
        Unauthenticated: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `FORBIDDEN` or `CALLER_NOT_ALLOWED`; `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `MACHINE_NOT_FOUND`. */
        MachineNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `MACHINE_RETIRED`: a retired machine cannot be changed. */
        MachineRetired: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `VALIDATION_ERROR` with `details`. */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `INTERNAL_ERROR`. */
        InternalError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `DEPENDENCY_UNAVAILABLE`: a dependency (for example Inventory) does not answer; the client retries. */
        DependencyUnavailable: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `UPSTREAM_TIMEOUT`. */
        UpstreamTimeout: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
    };
    parameters: {
        /** @description Trace id created at the gateway and propagated between services. */
        TraceId: string;
        MachineId: string;
        Limit: number;
        Offset: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listMachines: {
        parameters: {
            query?: {
                /** @description Filter by status. */
                status?: components["schemas"]["MachineStatus"];
                /** @description Bounding box `minLongitude,minLatitude,maxLongitude,maxLatitude` (WGS84 degrees). */
                bbox?: string;
                /** @description Case-insensitive substring match on code, name and address. */
                q?: string;
                limit?: components["parameters"]["Limit"];
                offset?: components["parameters"]["Offset"];
            };
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Page of machines. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    createMachine: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MachineCreate"];
            };
        };
        responses: {
            /** @description Machine created together with its first key. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineCreated"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            /** @description `MACHINE_CODE_TAKEN`: another machine already uses this code. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    getMachine: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The machine (also when retired). */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    updateMachine: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MachineUpdate"];
            };
        };
        responses: {
            /** @description Updated machine. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            409: components["responses"]["MachineRetired"];
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    retireMachine: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Machine retired (or already retired). */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            /** @description `MACHINE_HAS_STOCK`: Inventory still holds stock for this machine. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    setMachineStatus: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MachineStatusIn"];
            };
        };
        responses: {
            /** @description Machine with its current status. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            /** @description `INVALID_STATE_TRANSITION` or `MACHINE_RETIRED`. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    listMachineKeys: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Keys of the machine. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["KeyList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    createMachineKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["KeyIn"];
            };
        };
        responses: {
            /** @description Key created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["KeyCreated"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            /** @description `MACHINE_RETIRED` or `KEY_LIMIT_REACHED` (3 active keys already). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    revokeMachineKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["MachineId"];
                keyId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Key revoked (or already revoked). */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            /** @description `KEY_NOT_FOUND` (or `MACHINE_NOT_FOUND` when the machine is unknown). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    verifyMachineKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MachineKeyVerifyIn"];
            };
        };
        responses: {
            /** @description Key is valid. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineKeyVerifyOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
}
