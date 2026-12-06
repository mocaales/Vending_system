export interface paths {
    "/v1/measurements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Record a measurement
         * @description Sent by the machine (simulator) through the gateway path `/api/v1/device/measurements`.
         *     The gateway verifies the machine key and sets `X-Machine-Id`; `machineId` in the body
         *     must equal it. Idempotent by `measurementId`: the same id with the same body returns 200
         *     without re-evaluating alert rules; the same id with a different body returns 409
         *     `MEASUREMENT_ID_CONFLICT`. A new measurement triggers alert rule evaluation
         *     (docs/01 section 6.2).
         */
        post: operations["createMeasurement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/measurements/{machineId}": {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        /**
         * List measurements of a machine
         * @description Ordered by `observedAt` ascending. The window `from`..`to` is at most 7 days; by default
         *     it is the last 24 hours (`to` = now, `from` = `to` minus 24 h). A larger window,
         *     `from` after `to`, or `from`/`to` before 2020-01-01T00:00:00Z returns 422
         *     `VALIDATION_ERROR`.
         */
        get: operations["listMeasurements"];
        put?: never;
        post?: never;
        /**
         * Purge old measurements of a machine
         * @description Permanent deletion of measurements observed before `before`, which must be older than
         *     7 days. Alerts are not deleted. Repeating the call returns 200 with `deleted: 0`.
         */
        delete: operations["purgeMeasurements"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/monitoring/{machineId}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get reachability and last measurement
         * @description `ONLINE` when the last measurement is not older than `noDataMaxSeconds`, `OFFLINE` when
         *     it is older, `UNKNOWN` when the machine has no measurement yet.
         */
        get: operations["getMachineStatus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/alerts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List alerts
         * @description Newest first (by `openedAt`). Filters combine with AND.
         */
        get: operations["listAlerts"];
        put?: never;
        /**
         * Report low stock or expiring stock of a machine (internal)
         * @description Internal, Inventory only; never routed to external clients. The report is of type
         *     `LOW_STOCK` (slots at or below their threshold) or `EXPIRING_SOON` (slots whose batch
         *     expires within Inventory's `EXPIRY_WARNING_DAYS`, expired stock included). It is the full
         *     current picture for that type:
         *     - no active alert of the type and `slots` not empty: opens one (201);
         *     - an active alert and `slots` not empty: replaces its slot list (200);
         *     - `slots` empty: resolves the active alert automatically (200), or changes nothing
         *       when there is none (200).
         *     Idempotent by `version` (increasing per machine and type, independent between the two
         *     types): a version lower than or equal to the last accepted one returns 200 without change
         *     (`outcome: IGNORED`). Both types are resolved only by this report, never by an operator.
         */
        post: operations["reportLowStock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/alerts/{id}/acknowledgement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Acknowledge an active alert
         * @description No request body; `acknowledgedBy` is the `X-Operator-Id`. Acknowledgement does not
         *     resolve the alert. Repeating the call returns 200 without change and keeps the first
         *     acknowledgement. An already resolved alert returns 409 `ALERT_NOT_ACTIVE`.
         */
        put: operations["acknowledgeAlert"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/alerts/{id}/resolution": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Resolve an alert manually
         * @description Allowed only for `TEMPERATURE_HIGH`, `DOOR_OPEN` and `OFFLINE`; does not require
         *     acknowledgement. Sets `resolution: MANUAL`. If the condition persists, the next
         *     evaluation opens a new alert. Repeating the call on a resolved alert returns 200
         *     without change. `LOW_STOCK` and `EXPIRING_SOON` return 409 `ALERT_TYPE_NOT_RESOLVABLE`.
         */
        put: operations["resolveAlert"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/thresholds/{machineId}": {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        /**
         * Get thresholds of a machine
         * @description Without stored thresholds returns the defaults with `isDefault: true`.
         */
        get: operations["getThresholds"];
        /**
         * Replace thresholds of a machine
         * @description Idempotent replacement. `resetTempC` must be lower than `maxTempC`, otherwise 422 `VALIDATION_ERROR`.
         */
        put: operations["replaceThresholds"];
        post?: never;
        /**
         * Reset thresholds to the defaults
         * @description Deletes the stored thresholds. Repeating the call returns 204.
         */
        delete: operations["resetThresholds"];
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
             * @description Machine-readable code, for example `ALERT_NOT_FOUND`.
             * @example ALERT_NOT_FOUND
             */
            code: string;
            /** @description Short English text; the UI maps `code` to Slovenian. */
            message: string;
            traceId: string;
            /** @description Only for `VALIDATION_ERROR`. */
            details?: components["schemas"]["ValidationErrorDetail"][];
        };
        ValidationErrorDetail: {
            /** @example temperatureC */
            field: string;
            /** @example must be a decimal string */
            issue: string;
        };
        /**
         * @description Decimal number as a string (no floating point).
         * @example 4.2
         */
        DecimalString: string;
        /** @enum {string} */
        DoorState: "OPEN" | "CLOSED";
        /** @enum {string} */
        Reachability: "ONLINE" | "OFFLINE" | "UNKNOWN";
        /** @enum {string} */
        AlertType: "TEMPERATURE_HIGH" | "DOOR_OPEN" | "OFFLINE" | "LOW_STOCK" | "EXPIRING_SOON";
        /**
         * @description Independent of acknowledgement.
         * @enum {string}
         */
        AlertStatus: "ACTIVE" | "RESOLVED";
        /** @enum {string} */
        Resolution: "AUTO" | "MANUAL";
        /** @enum {string} */
        NotificationStatus: "PENDING" | "SENT" | "FAILED";
        /**
         * @description One reading of a machine. Shared component (docs/03 sections 3.2 and 10).
         * @example {
         *       "measurementId": "9e2d7b30-8c41-4a6f-b5d2-0a3f6c8e1d92",
         *       "machineId": "0d9c4a52-3b1e-4f6a-8c27-91e5a7b3d410",
         *       "observedAt": "2026-11-17T08:30:00Z",
         *       "temperatureC": "4.2",
         *       "doorState": "CLOSED"
         *     }
         */
        MeasurementIn: {
            /**
             * Format: uuid
             * @description Created by the simulator; the idempotency key.
             */
            measurementId: string;
            /**
             * Format: uuid
             * @description Must be the machine of the key (`X-Machine-Id`).
             */
            machineId: string;
            /**
             * Format: date-time
             * @description UTC; not before 2020-01-01T00:00:00Z and at most 5 minutes in the future.
             */
            observedAt: string;
            temperatureC: components["schemas"]["DecimalString"];
            doorState: components["schemas"]["DoorState"];
        };
        MeasurementOut: {
            /** Format: uuid */
            measurementId: string;
            /** Format: uuid */
            machineId: string;
            /** Format: date-time */
            observedAt: string;
            temperatureC: components["schemas"]["DecimalString"];
            doorState: components["schemas"]["DoorState"];
            /** Format: date-time */
            receivedAt: string;
        };
        MeasurementList: {
            items: components["schemas"]["MeasurementOut"][];
            total: number;
            limit: number;
            offset: number;
        };
        PurgeResult: {
            deleted: number;
        };
        MachineMonitoringStatus: {
            /** Format: uuid */
            machineId: string;
            reachability: components["schemas"]["Reachability"];
            /** @description Null when `reachability` is `UNKNOWN`. */
            lastMeasurement: components["schemas"]["MeasurementOut"] | null;
        };
        LowStockSlot: {
            /** @example A1 */
            slotCode: string;
            /** Format: uuid */
            productId: string;
            quantity: number;
            lowStockThreshold: number;
        };
        /** @description Full current low-stock picture of one machine, sent by Inventory. */
        LowStockReport: {
            /** Format: uuid */
            machineId: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "LowStockReport";
            /** @description Increasing per machine; a version not above the last accepted one is ignored. */
            version: number;
            /** @description Slots at or below their threshold. Empty resolves the alert. */
            slots: components["schemas"]["LowStockSlot"][];
        };
        ExpiringSoonSlot: {
            /** @example A1 */
            slotCode: string;
            /** Format: uuid */
            productId: string;
            batchCode: string;
            /** Format: date */
            expiryDate: string;
            quantity: number;
        };
        /** @description Full current expiring-stock picture of one machine, sent by Inventory. */
        ExpiringSoonReport: {
            /** Format: uuid */
            machineId: string;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "ExpiringSoonReport";
            /** @description Increasing per machine, independent of the `LOW_STOCK` version. */
            version: number;
            /** @description Slots whose batch expires soon or has expired. Empty resolves the alert. */
            slots: components["schemas"]["ExpiringSoonSlot"][];
        };
        LowStockReportResult: {
            /**
             * @description `OPENED` (201), `UPDATED` (slot list replaced), `RESOLVED` (empty report resolved
             *     the alert), `IGNORED` (stale version), `NO_CHANGE` (empty report, nothing active).
             * @enum {string}
             */
            outcome: "OPENED" | "UPDATED" | "RESOLVED" | "IGNORED" | "NO_CHANGE";
            /** @description The affected alert; null when `outcome` is `NO_CHANGE`. */
            alert: components["schemas"]["AlertOut"] | null;
        };
        AlertNotification: {
            status: components["schemas"]["NotificationStatus"];
            attempts: number;
        };
        AlertOut: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            machineId: string;
            type: components["schemas"]["AlertType"];
            status: components["schemas"]["AlertStatus"];
            /** Format: date-time */
            openedAt: string;
            /** Format: date-time */
            acknowledgedAt: string | null;
            /**
             * Format: uuid
             * @description Operator id (`X-Operator-Id`).
             */
            acknowledgedBy: string | null;
            /** Format: date-time */
            resolvedAt: string | null;
            /**
             * Format: uuid
             * @description Operator id for a manual resolution; null for `AUTO`.
             */
            resolvedBy: string | null;
            resolution: components["schemas"]["Resolution"] | null;
            resolutionNote: string | null;
            /**
             * Format: date-time
             * @description When the unacknowledged alarm was escalated by e-mail; null if not (yet).
             */
            escalatedAt: string | null;
            notification: components["schemas"]["AlertNotification"];
            /** @description Only for `LOW_STOCK` and `EXPIRING_SOON`; the slot shape follows `type`. */
            slots?: (components["schemas"]["LowStockSlot"] | components["schemas"]["ExpiringSoonSlot"])[];
        };
        AlertList: {
            items: components["schemas"]["AlertOut"][];
            total: number;
            limit: number;
            offset: number;
        };
        ResolveIn: {
            note?: string;
        };
        ThresholdsIn: {
            /** @description Opens `TEMPERATURE_HIGH` when exceeded `consecutiveReadings` times in a row. Default `"8.0"`. */
            maxTempC: components["schemas"]["DecimalString"];
            /** @description Resolves `TEMPERATURE_HIGH` at or below this value; must be lower than `maxTempC`. Default `"7.0"`. */
            resetTempC: components["schemas"]["DecimalString"];
            /** @description Default 2. */
            consecutiveReadings: number;
            /** @description Default 120. */
            doorOpenMaxSeconds: number;
            /** @description Default 300. */
            noDataMaxSeconds: number;
            /** @description Minutes after which an unacknowledged ACTIVE alarm is escalated by one extra e-mail. Absent or `null` = off (PUT replaces the record). */
            escalationMinutes?: number | null;
        };
        ThresholdsOut: {
            /** Format: uuid */
            machineId: string;
            maxTempC: components["schemas"]["DecimalString"];
            resetTempC: components["schemas"]["DecimalString"];
            consecutiveReadings: number;
            doorOpenMaxSeconds: number;
            noDataMaxSeconds: number;
            escalationMinutes: number | null;
            /** @description True when no thresholds are stored and the defaults apply. */
            isDefault: boolean;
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
        /** @description `ALERT_NOT_FOUND`. */
        AlertNotFound: {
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
        /** @description `DEPENDENCY_UNAVAILABLE`: a dependency does not answer; the client retries. */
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
        AlertId: string;
        Limit: number;
        Offset: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    createMeasurement: {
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
                "application/json": components["schemas"]["MeasurementIn"];
            };
        };
        responses: {
            /** @description Same `measurementId` with the same body was already stored; nothing changed. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeasurementOut"];
                };
            };
            /** @description Measurement stored (first time). */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeasurementOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            /** @description `MACHINE_KEY_MISMATCH` (body `machineId` is not the machine of the key), `FORBIDDEN` or `CALLER_NOT_ALLOWED`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            /** @description `MEASUREMENT_ID_CONFLICT`: the same `measurementId` was stored with a different body. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            /** @description `VALIDATION_ERROR` (with `details`, also for `observedAt` before 2020-01-01T00:00:00Z), `REFERENCE_NOT_FOUND` (unknown machine) or `TIMESTAMP_OUT_OF_RANGE` (`observedAt` more than 5 minutes in the future). */
            422: {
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
    listMeasurements: {
        parameters: {
            query?: {
                /** @description Start of the window (inclusive); not before 2020-01-01T00:00:00Z. */
                from?: string;
                /** @description End of the window (exclusive); not before 2020-01-01T00:00:00Z. */
                to?: string;
                limit?: components["parameters"]["Limit"];
                offset?: components["parameters"]["Offset"];
            };
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Page of measurements in the window. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeasurementList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    purgeMeasurements: {
        parameters: {
            query: {
                /** @description Delete measurements observed strictly before this instant; must be more than 7 days in the past and not before 2020-01-01T00:00:00Z. */
                before: string;
            };
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Number of deleted measurements. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PurgeResult"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            /** @description `VALIDATION_ERROR`: `before` is missing, not older than 7 days, or before 2020-01-01T00:00:00Z. */
            422: {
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
    getMachineStatus: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Current monitoring status. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MachineMonitoringStatus"];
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
    listAlerts: {
        parameters: {
            query?: {
                machineId?: string;
                status?: components["schemas"]["AlertStatus"];
                /** @description `true` only acknowledged alerts, `false` only unacknowledged ones. */
                acknowledged?: boolean;
                type?: components["schemas"]["AlertType"];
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
            /** @description Page of alerts. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AlertList"];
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
    reportLowStock: {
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
                "application/json": components["schemas"]["LowStockReport"] | components["schemas"]["ExpiringSoonReport"];
            };
        };
        responses: {
            /** @description Report accepted without opening an alert (updated, resolved, ignored or nothing to do). */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LowStockReportResult"];
                };
            };
            /** @description A new `LOW_STOCK` or `EXPIRING_SOON` alert was opened. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LowStockReportResult"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            /** @description `CALLER_NOT_ALLOWED`: only Inventory may report (internal operation). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            /** @description `VALIDATION_ERROR` (with `details`) or `REFERENCE_NOT_FOUND` (unknown machine). */
            422: {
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
    acknowledgeAlert: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["AlertId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The alert with its acknowledgement. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AlertOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["AlertNotFound"];
            /** @description `ALERT_NOT_ACTIVE`: the alert is already resolved. */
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
    resolveAlert: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["AlertId"];
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["ResolveIn"];
            };
        };
        responses: {
            /** @description The resolved alert. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AlertOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["AlertNotFound"];
            /** @description `ALERT_TYPE_NOT_RESOLVABLE`: `LOW_STOCK` and `EXPIRING_SOON` are resolved only by the Inventory report. */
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
    getThresholds: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Effective thresholds. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ThresholdsOut"];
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
    replaceThresholds: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ThresholdsIn"];
            };
        };
        responses: {
            /** @description Stored thresholds. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ThresholdsOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["MachineNotFound"];
            422: components["responses"]["ValidationError"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    resetThresholds: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: components["parameters"]["MachineId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Thresholds reset (or already default). */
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
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
}
