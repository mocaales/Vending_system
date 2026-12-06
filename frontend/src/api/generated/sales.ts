export interface paths {
    "/v1/sales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List sales
         * @description Newest `occurredAt` first. `from` is inclusive and `to` is exclusive. Product calls this with
         *     `productId`, `reconciliation=NEEDS_RECONCILIATION` and `limit=1` before archiving a product.
         */
        get: operations["listSales"];
        put?: never;
        /**
         * Record a sale
         * @description Called by a machine through the gateway. Idempotent by `saleId`: the same content again
         *     returns 200 with the existing result; the same `saleId` with a different body returns 409
         *     `SALE_ID_CONFLICT`. `machineId` must match the authenticated machine (`X-Machine-Id`),
         *     otherwise 403 `MACHINE_KEY_MISMATCH`.
         *
         *     `X-Machine-Id` counts only together with the gateway's `X-Service-Token`. Without it, or
         *     when it is blank, the request is 403 `CALLER_NOT_ALLOWED` (an `X-Operator-Id` instead does
         *     not help). A value that is not a UUID, both `X-Machine-Id` and `X-Operator-Id`, or an
         *     identity header sent more than once (also as a comma-joined list) is 401 `UNAUTHENTICATED`.
         *     These checks run before any other work; a rejected request stores nothing.
         *
         *     On receipt Sales checks the product (Product) and the slot (Inventory); an unknown one is
         *     422 `REFERENCE_NOT_FOUND`. `occurredAt` more than 5 minutes in the future is 422
         *     `TIMESTAMP_OUT_OF_RANGE`. If Product or Inventory does not answer, the response is 503, nothing
         *     is stored and the simulator repeats the request with the same `saleId`.
         *
         *     The stock decrease happens afterwards, once per `saleId`, through an outbox; the sale starts
         *     in reconciliation state `PENDING`.
         */
        post: operations["recordSale"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sales statistics over all machines
         * @description Static path, distinct from `/v1/sales/{saleId}`. Totals are grouped by currency; `topProducts`
         *     holds the best-selling products by quantity, at most `top`.
         */
        get: operations["getSalesStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/stats/daily": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Daily sales series
         * @description Static path, distinct from `/v1/sales/stats/{machineId}`. `from` and `to` are UTC dates, both
         *     inclusive, at most 92 days. Every date of the window is present for each currency seen in
         *     it; days without sales carry zeros. A window without any sale yields each date once with
         *     currency `EUR` and zeros.
         */
        get: operations["getDailySalesStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Export sales as CSV
         * @description Static path, distinct from `/v1/sales/{saleId}`. Streamed page by page, ordered by
         *     `occurredAt`, `saleId`. Columns: `saleId,occurredAt,machineId,slotId,productId,quantity,`
         *     `unitPricePaid,currency,paymentMethod,inventoryState`; RFC 4180 quoting, CRLF line ends.
         *     Same window rules as the daily statistics; a rejected request is a JSON error.
         */
        get: operations["exportSales"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/stats/{machineId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sales statistics of one machine
         * @description Static prefix `stats`, distinct from `/v1/sales/{saleId}`. A machine without sales returns
         *     empty `totals` and `topProducts`.
         */
        get: operations["getMachineSalesStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/{saleId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a sale
         * @description Includes the reconciliation state and, once closed, the reconciliation record.
         */
        get: operations["getSale"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/{saleId}/reconciliation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Close a stock mismatch
         * @description Moves a sale from `NEEDS_RECONCILIATION` to `RESOLVED` (terminal) with a resolution and note.
         *     Sales does not change stock; `ADJUSTED` records that the operator already corrected stock in
         *     Inventory. The same body on an already resolved sale returns 200 without change; a different
         *     body, or a sale in any other state, returns 409 `INVALID_STATE_TRANSITION`.
         */
        put: operations["resolveReconciliation"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/closings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List daily closings
         * @description Static path, distinct from `/v1/sales/{saleId}`. Newest `date` first. `from` and `to` are inclusive dates.
         */
        get: operations["listClosings"];
        put?: never;
        /**
         * Create a daily closing
         * @description Static path, distinct from `/v1/sales/{saleId}`. Not idempotent. Creates a `DRAFT` closing with
         *     totals computed from the sales whose `occurredAt` falls in the UTC day `date`. `date` must be a
         *     UTC day before today. Without `machineId` the closing covers all machines. There is one closing
         *     per (`date`, `machineId`). Sales does not call Machine: a closing for a `machineId` with no
         *     sales has zero totals, consistent with `GET /v1/sales/stats/{machineId}` returning empty totals.
         */
        post: operations["createClosing"];
        /**
         * Delete all draft closings of a day
         * @description Static path, distinct from `/v1/sales/{saleId}`. Permanently deletes every `DRAFT` closing of
         *     `date` (all scopes); confirmed closings are skipped. Repeating the call returns 200 with
         *     `deleted: 0`.
         */
        delete: operations["deleteClosingsByDate"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sales/closings/{id}": {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["ClosingId"];
            };
            cookie?: never;
        };
        /** Get a daily closing */
        get: operations["getClosing"];
        /**
         * Recompute or confirm a closing
         * @description On a `DRAFT` closing with `status: DRAFT` it replaces the note and recomputes the totals.
         *     With `status: CONFIRMED` it confirms the closing (terminal) after a last recomputation;
         *     confirming requires `openReconciliations` to be 0. The same body on a confirmed closing
         *     returns 200 without change; any other change to a confirmed closing is 409 `CLOSING_CONFIRMED`.
         *     Later sales never change confirmed totals.
         */
        put: operations["updateClosing"];
        post?: never;
        /**
         * Delete a draft closing
         * @description Permanent deletion, only for `DRAFT`. Repeating the call returns 404 `CLOSING_NOT_FOUND`.
         */
        delete: operations["deleteClosing"];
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
             * @description Machine-readable code, for example `SALE_ID_CONFLICT`.
             * @example SALE_ID_CONFLICT
             */
            code: string;
            /** @description Short English text; the UI maps `code` to Slovenian. */
            message: string;
            traceId: string;
            /** @description Only for `VALIDATION_ERROR`. */
            details?: components["schemas"]["ValidationErrorDetail"][];
        };
        ValidationErrorDetail: {
            /** @example quantity */
            field: string;
            /** @example must be >= 1 */
            issue: string;
        };
        /**
         * @description Non-negative decimal string, at most 2 decimals.
         * @example 2.50
         */
        Money: string;
        /**
         * @description ISO 4217 code; `EUR` in the prototype.
         * @example EUR
         */
        Currency: string;
        /**
         * @description Informational only.
         * @enum {string}
         */
        PaymentMethod: "CASH" | "CARD" | "OTHER";
        /**
         * @description `PENDING`: stock decrease not yet confirmed (also while retried after a network failure).
         *     `APPLIED`: Inventory applied the decrease.
         *     `NEEDS_RECONCILIATION`: mismatch between sale and stock.
         *     `RESOLVED`: closed by an operator (terminal).
         * @enum {string}
         */
        ReconciliationState: "PENDING" | "APPLIED" | "NEEDS_RECONCILIATION" | "RESOLVED";
        /**
         * @description `ADJUSTED`: stock was corrected in Inventory. `WRITTEN_OFF`: the difference is accepted without a correction.
         * @enum {string}
         */
        ReconciliationResolution: "ADJUSTED" | "WRITTEN_OFF";
        /**
         * @description `CONFIRMED` is terminal.
         * @enum {string}
         */
        ClosingStatus: "DRAFT" | "CONFIRMED";
        /**
         * @description A sale sent by a machine. All fields are required. `saleId` is created by the simulator and kept
         *     until acceptance is confirmed. `slotId` carries the `slotCode` of the slot.
         * @example {
         *       "saleId": "6b1f0c2e-5a34-4d7e-9a10-2f6c1b7d8e01",
         *       "machineId": "0d9c4a52-3b1e-4f6a-8c27-91e5a7b3d410",
         *       "slotId": "A1",
         *       "productId": "c3a8f7d4-12ab-4e55-b6c9-5d0e8a1f2b73",
         *       "quantity": 1,
         *       "unitPricePaid": "2.50",
         *       "currency": "EUR",
         *       "paymentMethod": "CARD",
         *       "occurredAt": "2026-11-17T08:30:00Z"
         *     }
         */
        SaleEvent: {
            /** Format: uuid */
            saleId: string;
            /** Format: uuid */
            machineId: string;
            /** @description `slotCode` of the slot, for example `A1`. */
            slotId: string;
            /** Format: uuid */
            productId: string;
            quantity: number;
            unitPricePaid: components["schemas"]["Money"];
            currency: components["schemas"]["Currency"];
            paymentMethod: components["schemas"]["PaymentMethod"];
            /**
             * Format: date-time
             * @description UTC time of the sale. Not before `2020-01-01T00:00:00Z`; an earlier time is 422 `VALIDATION_ERROR`.
             */
            occurredAt: string;
        };
        InventoryResult: {
            state: components["schemas"]["ReconciliationState"];
            /**
             * @description Why the sale needs reconciliation; null otherwise.
             * @enum {string|null}
             */
            reason?: "PRODUCT_MISMATCH" | "INSUFFICIENT_STOCK" | null;
        };
        ReconciliationRecord: {
            resolution: components["schemas"]["ReconciliationResolution"];
            /** @description Length in characters (code points), 1 to 500. Not only whitespace, no lone surrogates; control characters other than tab and newline are refused. */
            note: string;
            /** Format: date-time */
            resolvedAt: string;
            /**
             * Format: uuid
             * @description Operator id.
             */
            resolvedBy: string;
        };
        SaleOut: {
            /** Format: uuid */
            saleId: string;
            /** Format: uuid */
            machineId: string;
            slotId: string;
            /** Format: uuid */
            productId: string;
            quantity: number;
            unitPricePaid: components["schemas"]["Money"];
            currency: components["schemas"]["Currency"];
            paymentMethod: components["schemas"]["PaymentMethod"];
            /** Format: date-time */
            occurredAt: string;
            /**
             * Format: date-time
             * @description When Sales stored the sale.
             */
            receivedAt: string;
            inventory: components["schemas"]["InventoryResult"];
            /** @description Present only after an operator closed the mismatch. */
            reconciliation?: components["schemas"]["ReconciliationRecord"] | null;
        };
        SaleList: {
            items: components["schemas"]["SaleOut"][];
            total: number;
            limit: number;
            offset: number;
        };
        ReconciliationIn: {
            resolution: components["schemas"]["ReconciliationResolution"];
            /** @description Length in characters (code points), 1 to 500. Not only whitespace, no lone surrogates; control characters other than tab and newline are refused. */
            note: string;
        };
        Totals: {
            currency: components["schemas"]["Currency"];
            salesCount: number;
            quantity: number;
            turnover: components["schemas"]["Money"];
        };
        TopProduct: {
            /** Format: uuid */
            productId: string;
            quantity: number;
            turnover: components["schemas"]["Money"];
        };
        SalesStatsOut: {
            /** @description One entry per currency. */
            totals: components["schemas"]["Totals"][];
            topProducts: components["schemas"]["TopProduct"][];
        };
        DayTotals: {
            /** Format: date */
            date: string;
            currency: components["schemas"]["Currency"];
            salesCount: number;
            quantity: number;
            turnover: components["schemas"]["Money"];
        };
        DayProduct: {
            /** Format: date */
            date: string;
            /** Format: uuid */
            productId: string;
            quantity: number;
            turnover: components["schemas"]["Money"];
        };
        DailyStatsOut: {
            /** @description Sorted by date, then currency; every date of the window. */
            days: components["schemas"]["DayTotals"][];
            /** @description Only days with sales; sorted by date, quantity (descending), productId. */
            products: components["schemas"]["DayProduct"][];
        };
        ClosingIn: {
            /**
             * Format: date
             * @description UTC day, before today.
             */
            date: string;
            /**
             * Format: uuid
             * @description Machine to close; omit for all machines.
             */
            machineId?: string;
            note?: string;
        };
        ClosingUpdate: {
            note?: string;
            status: components["schemas"]["ClosingStatus"];
        };
        ClosingOut: {
            /** Format: uuid */
            id: string;
            /** Format: date */
            date: string;
            /**
             * Format: uuid
             * @description Null when the closing covers all machines.
             */
            machineId?: string | null;
            status: components["schemas"]["ClosingStatus"];
            note: string;
            totals: components["schemas"]["Totals"][];
            /** @description Sales in scope still in `NEEDS_RECONCILIATION`; confirming requires 0. */
            openReconciliations: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: uuid */
            createdBy: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            confirmedAt?: string | null;
            /** Format: uuid */
            confirmedBy?: string | null;
        };
        ClosingList: {
            items: components["schemas"]["ClosingOut"][];
            total: number;
            limit: number;
            offset: number;
        };
        ClosingsDeleted: {
            deleted: number;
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
        /** @description `SALE_NOT_FOUND`. */
        SaleNotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["Error"];
            };
        };
        /** @description `CLOSING_NOT_FOUND`. */
        ClosingNotFound: {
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
        /** @description `DEPENDENCY_UNAVAILABLE`: a dependency (for example Product, Inventory or Machine) does not answer; the client retries. */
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
        SaleId: string;
        ClosingId: string;
        /** @description Count sales with `occurredAt` at or after this time. */
        StatsFrom: string;
        /** @description Count sales with `occurredAt` before this time. */
        StatsTo: string;
        /** @description First UTC date of the window, inclusive. */
        DayFrom: string;
        /** @description Last UTC date of the window, inclusive; at most 92 days after `from`. */
        DayTo: string;
        OptionalMachineId: string;
        /** @description Maximum number of entries in `topProducts`. */
        Top: number;
        Limit: number;
        Offset: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listSales: {
        parameters: {
            query?: {
                /** @description Only sales of this machine. */
                machineId?: string;
                /** @description Only sales of this product. */
                productId?: string;
                /** @description Only sales with `occurredAt` at or after this time. */
                from?: string;
                /** @description Only sales with `occurredAt` before this time. */
                to?: string;
                /** @description Only sales in this reconciliation state. */
                reconciliation?: components["schemas"]["ReconciliationState"];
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
            /** @description Page of sales. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SaleList"];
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
    recordSale: {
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
                "application/json": components["schemas"]["SaleEvent"];
            };
        };
        responses: {
            /** @description Same `saleId` and same content seen before; the existing result is returned. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SaleOut"];
                };
            };
            /** @description Sale accepted and stored. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SaleOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            /** @description `UNAUTHENTICATED`: missing or invalid service token, or a malformed or ambiguous machine identity. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            /** @description `MACHINE_KEY_MISMATCH` (the key belongs to another machine than `machineId`) or `CALLER_NOT_ALLOWED` (not the gateway acting for a machine). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            /** @description `SALE_ID_CONFLICT`: the `saleId` exists with different content. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
            /** @description `VALIDATION_ERROR` (with `details`), `REFERENCE_NOT_FOUND` (unknown product or slot) or `TIMESTAMP_OUT_OF_RANGE` (`occurredAt` more than 5 minutes in the future). */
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
    getSalesStats: {
        parameters: {
            query?: {
                /** @description Count sales with `occurredAt` at or after this time. */
                from?: components["parameters"]["StatsFrom"];
                /** @description Count sales with `occurredAt` before this time. */
                to?: components["parameters"]["StatsTo"];
                /** @description Maximum number of entries in `topProducts`. */
                top?: components["parameters"]["Top"];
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
            /** @description Aggregated figures. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SalesStatsOut"];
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
    getDailySalesStats: {
        parameters: {
            query: {
                /** @description First UTC date of the window, inclusive. */
                from: components["parameters"]["DayFrom"];
                /** @description Last UTC date of the window, inclusive; at most 92 days after `from`. */
                to: components["parameters"]["DayTo"];
                machineId?: components["parameters"]["OptionalMachineId"];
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
            /** @description Daily totals and per-product figures. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DailyStatsOut"];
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
    exportSales: {
        parameters: {
            query: {
                /** @description First UTC date of the window, inclusive. */
                from: components["parameters"]["DayFrom"];
                /** @description Last UTC date of the window, inclusive; at most 92 days after `from`. */
                to: components["parameters"]["DayTo"];
                machineId?: components["parameters"]["OptionalMachineId"];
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
            /** @description CSV file with a header row. */
            200: {
                headers: {
                    /** @description `attachment; filename="prodaja_<from>_<to>.csv"` */
                    "Content-Disposition"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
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
    getMachineSalesStats: {
        parameters: {
            query?: {
                /** @description Count sales with `occurredAt` at or after this time. */
                from?: components["parameters"]["StatsFrom"];
                /** @description Count sales with `occurredAt` before this time. */
                to?: components["parameters"]["StatsTo"];
                /** @description Maximum number of entries in `topProducts`. */
                top?: components["parameters"]["Top"];
            };
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                machineId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Aggregated figures of the machine. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SalesStatsOut"];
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
    getSale: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                saleId: components["parameters"]["SaleId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The sale. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SaleOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["SaleNotFound"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    resolveReconciliation: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                saleId: components["parameters"]["SaleId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReconciliationIn"];
            };
        };
        responses: {
            /** @description The sale with its reconciliation record. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SaleOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["SaleNotFound"];
            /** @description `INVALID_STATE_TRANSITION`: the sale is not `NEEDS_RECONCILIATION`, or it is resolved with a different body. */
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
    listClosings: {
        parameters: {
            query?: {
                /** @description Closings with `date` on or after this date. */
                from?: string;
                /** @description Closings with `date` on or before this date. */
                to?: string;
                /** @description Only closings of this machine. */
                machineId?: string;
                /** @description Only closings in this status. */
                status?: components["schemas"]["ClosingStatus"];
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
            /** @description Page of closings. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClosingList"];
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
    createClosing: {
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
                "application/json": components["schemas"]["ClosingIn"];
            };
        };
        responses: {
            /** @description Draft closing created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClosingOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            /** @description `CLOSING_EXISTS`: a closing for this date and scope already exists. */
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
    deleteClosingsByDate: {
        parameters: {
            query: {
                /** @description UTC day whose drafts are deleted. */
                date: string;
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
            /** @description Number of deleted drafts. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClosingsDeleted"];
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
    getClosing: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["ClosingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The closing. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClosingOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["ClosingNotFound"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["DependencyUnavailable"];
            504: components["responses"]["UpstreamTimeout"];
        };
    };
    updateClosing: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["ClosingId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ClosingUpdate"];
            };
        };
        responses: {
            /** @description The closing after the update. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClosingOut"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["ClosingNotFound"];
            /** @description `CLOSING_CONFIRMED` (the closing is confirmed and the body differs) or `CLOSING_HAS_OPEN_RECONCILIATION` (confirmation while sales in scope still need reconciliation). */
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
    deleteClosing: {
        parameters: {
            query?: never;
            header?: {
                /** @description Trace id created at the gateway and propagated between services. */
                "X-Trace-Id"?: components["parameters"]["TraceId"];
            };
            path: {
                id: components["parameters"]["ClosingId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Draft deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthenticated"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["ClosingNotFound"];
            /** @description `CLOSING_CONFIRMED`: a confirmed closing cannot be deleted. */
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
}
