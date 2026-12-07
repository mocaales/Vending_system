export interface paths {
    "/v1/inventory/product/{product_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Product Stock
         * @description Predali z izdelkom v vseh avtomatih (UI jih prikaže pred arhiviranjem izdelka).
         */
        get: operations["list_product_stock_v1_inventory_product__product_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/refill": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Refill Slot
         * @description Polnitev predala (premik REFILL); idempotentno po refillId. Vrne predal po polnitvi.
         */
        post: operations["refill_slot_v1_inventory_refill_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/refill-plan": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Refill Plan
         * @description Predali, ki jih je treba napolniti ali izprazniti: `EMPTY`, `LOW_STOCK`, `EXPIRING_SOON`
         *     (rok v `expiryWithinDays` dneh) in `EXPIRED`. Predali brez razloga niso v seznamu.
         */
        get: operations["get_refill_plan_v1_inventory_refill_plan_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/movements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Movements
         * @description Premiki zaloge, najnovejši najprej; `from` je vključen, `to` ne.
         */
        get: operations["list_movements_v1_inventory_movements_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/expired": {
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
         * Remove Expired
         * @description Izprazni predale avtomata s poteklo zalogo (B4), po en premik REMOVAL na predal.
         */
        delete: operations["remove_expired_v1_inventory_expired_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/{machine_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Machine Stock
         * @description Zaloga avtomata po predalih.
         *
         *     Druge storitve dobijo odgovor brez klica v Machine (neznan avtomat: prazen seznam);
         *     za operaterja Inventory prej preveri avtomat (neznan: 404).
         */
        get: operations["list_machine_stock_v1_inventory__machine_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/{machine_id}/{slot}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Slot
         * @description Izpraznjen predal se vrne brez izdelka; nikoli nastavljen predal: 404.
         */
        get: operations["get_slot_v1_inventory__machine_id___slot__get"];
        /**
         * Set Slot
         * @description Nastavi predal (premik SET); idempotentno. Prej preveri avtomat v Machine in izdelek.
         */
        put: operations["set_slot_v1_inventory__machine_id___slot__put"];
        post?: never;
        /**
         * Empty Slot
         * @description Izprazni predal (premik REMOVAL); že prazen predal: 204 brez premika.
         */
        delete: operations["empty_slot_v1_inventory__machine_id___slot__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/{machine_id}/{slot}/threshold": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set Threshold
         * @description Idempotentna zamenjava praga nizke zaloge; vrne predal.
         */
        put: operations["set_threshold_v1_inventory__machine_id___slot__threshold_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/{machine_id}/{slot}/decrease": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Decrease Stock
         * @description Samo interno: delavec outboxa Sales enkrat na saleId.
         *
         *     Neskladje vrne 201 z NEEDS_RECONCILIATION; zaloga se takrat ne spremeni.
         *     Ponovitev z istim telesom vrne 200 s shranjenim rezultatom.
         */
        post: operations["decrease_stock_v1_inventory__machine_id___slot__decrease_post"];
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
        /**
         * DecreaseIn
         * @description Ena prodaja iz outboxa Sales.
         */
        DecreaseIn: {
            /**
             * Saleid
             * Format: uuid
             */
            saleId: string;
            /**
             * Productid
             * Format: uuid
             */
            productId: string;
            /** Quantity */
            quantity: number;
        };
        /** DecreaseOut */
        DecreaseOut: {
            result: components["schemas"]["DecreaseResult"];
            reason?: components["schemas"]["DecreaseReason"] | null;
            /** Quantityafter */
            quantityAfter: number;
        };
        /**
         * DecreaseReason
         * @enum {string}
         */
        DecreaseReason: "PRODUCT_MISMATCH" | "INSUFFICIENT_STOCK";
        /**
         * DecreaseResult
         * @enum {string}
         */
        DecreaseResult: "APPLIED" | "NEEDS_RECONCILIATION";
        /** ErrorDetail */
        ErrorDetail: {
            /** Field */
            field: string;
            /** Issue */
            issue: string;
        };
        /**
         * ErrorOut
         * @description Telo napake, kot ga opisuje OpenAPI.
         */
        ErrorOut: {
            /** Code */
            code: string;
            /** Message */
            message: string;
            /** Traceid */
            traceId: string;
            /** Details */
            details?: components["schemas"]["ErrorDetail"][] | null;
        };
        /**
         * ExpiredOut
         * @description Odstranjene potekle serije; ponovitev vrne prazen seznam.
         */
        ExpiredOut: {
            /** Removed */
            removed: components["schemas"]["RemovedOut"][];
        };
        /** MovementOut */
        MovementOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Machineid
             * Format: uuid
             */
            machineId: string;
            /** Slot */
            slot: string;
            type: components["schemas"]["MovementType"];
            /**
             * Productid
             * Format: uuid
             */
            productId: string;
            /** Batchcode */
            batchCode: string | null;
            /** Quantity */
            quantity: number;
            /** Saleid */
            saleId: string | null;
            /** Refillid */
            refillId: string | null;
            /**
             * Occurredat
             * Format: date-time
             */
            occurredAt: string;
        };
        /**
         * MovementType
         * @enum {string}
         */
        MovementType: "SET" | "REFILL" | "REMOVAL" | "SALE";
        /** Page[MovementOut] */
        Page_MovementOut_: {
            /** Items */
            items: components["schemas"]["MovementOut"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /** Page[SlotOut] */
        Page_SlotOut_: {
            /** Items */
            items: components["schemas"]["SlotOut"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /**
         * RefillIn
         * @description Polnitev predala; isti refillId z istim telesom ne podvoji količine.
         */
        RefillIn: {
            /**
             * Refillid
             * Format: uuid
             */
            refillId: string;
            /**
             * Machineid
             * Format: uuid
             */
            machineId: string;
            /** Slot */
            slot: string;
            /**
             * Productid
             * Format: uuid
             */
            productId: string;
            /** Batchcode */
            batchCode: string;
            /**
             * Expirydate
             * Format: date
             */
            expiryDate: string;
            /** Quantity */
            quantity: number;
        };
        /**
         * RefillPlanItem
         * @description Predal v planu polnjenja in razlogi, zakaj je v njem.
         */
        RefillPlanItem: {
            /**
             * Machineid
             * Format: uuid
             */
            machineId: string;
            /** Slot */
            slot: string;
            /** Productid */
            productId: string | null;
            /** Batchcode */
            batchCode: string | null;
            /** Expirydate */
            expiryDate: string | null;
            /** Quantity */
            quantity: number;
            /** Lowstockthreshold */
            lowStockThreshold: number;
            /** Reasons */
            reasons: components["schemas"]["RefillReason"][];
        };
        /** RefillPlanOut */
        RefillPlanOut: {
            /** Items */
            items: components["schemas"]["RefillPlanItem"][];
            /** Total */
            total: number;
        };
        /**
         * RefillReason
         * @enum {string}
         */
        RefillReason: "EMPTY" | "LOW_STOCK" | "EXPIRING_SOON" | "EXPIRED";
        /** RemovedOut */
        RemovedOut: {
            /** Slot */
            slot: string;
            /**
             * Productid
             * Format: uuid
             */
            productId: string;
            /** Batchcode */
            batchCode: string | null;
            /** Quantity */
            quantity: number;
        };
        /** SlotOut */
        SlotOut: {
            /**
             * Machineid
             * Format: uuid
             */
            machineId: string;
            /** Slot */
            slot: string;
            /** Productid */
            productId: string | null;
            /** Batchcode */
            batchCode: string | null;
            /** Expirydate */
            expiryDate: string | null;
            /** Quantity */
            quantity: number;
            /** Lowstockthreshold */
            lowStockThreshold: number;
        };
        /**
         * SlotSet
         * @description Telo za nastavitev predala; vsa polja so obvezna. Praznjenje je DELETE.
         */
        SlotSet: {
            /**
             * Productid
             * Format: uuid
             */
            productId: string;
            /** Batchcode */
            batchCode: string;
            /**
             * Expirydate
             * Format: date
             */
            expiryDate: string;
            /** Quantity */
            quantity: number;
            /** Lowstockthreshold */
            lowStockThreshold: number;
        };
        /** ThresholdIn */
        ThresholdIn: {
            /** Lowstockthreshold */
            lowStockThreshold: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    list_product_stock_v1_inventory_product__product_id__get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
            };
            header?: never;
            path: {
                product_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Page_SlotOut_"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    refill_slot_v1_inventory_refill_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RefillIn"];
            };
        };
        responses: {
            /** @description Repeated refill; the quantity is not added again. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotOut"];
                };
            };
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `MACHINE_NOT_FOUND` or `SLOT_NOT_FOUND` (the machine has no such slot). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `REFILL_ID_CONFLICT`, `SLOT_HAS_OTHER_BATCH`, `PRODUCT_ARCHIVED` or `MACHINE_RETIRED`. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` (also an expired batch or more than 1000 items) or `REFERENCE_NOT_FOUND` (unknown product). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    get_refill_plan_v1_inventory_refill_plan_get: {
        parameters: {
            query?: {
                machineId?: string | null;
                expiryWithinDays?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RefillPlanOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    list_movements_v1_inventory_movements_get: {
        parameters: {
            query?: {
                machineId?: string | null;
                productId?: string | null;
                type?: components["schemas"]["MovementType"] | null;
                from?: string | null;
                to?: string | null;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Page_MovementOut_"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    remove_expired_v1_inventory_expired_delete: {
        parameters: {
            query: {
                machineId: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExpiredOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `MACHINE_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    list_machine_stock_v1_inventory__machine_id__get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
            };
            header?: never;
            path: {
                machine_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Page_SlotOut_"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `MACHINE_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    get_slot_v1_inventory__machine_id___slot__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                machine_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `SLOT_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    set_slot_v1_inventory__machine_id___slot__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                machine_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SlotSet"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `MACHINE_NOT_FOUND` or `SLOT_NOT_FOUND` (the machine has no such slot). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `SLOT_NOT_EMPTY`, `PRODUCT_ARCHIVED` or `MACHINE_RETIRED`. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` or `REFERENCE_NOT_FOUND` (unknown product). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    empty_slot_v1_inventory__machine_id___slot__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                machine_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `SLOT_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    set_threshold_v1_inventory__machine_id___slot__threshold_put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                machine_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ThresholdIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `SLOT_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    decrease_stock_v1_inventory__machine_id___slot__decrease_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                machine_id: string;
                slot: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DecreaseIn"];
            };
        };
        responses: {
            /** @description Repeated request; the stored result. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DecreaseOut"];
                };
            };
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DecreaseOut"];
                };
            };
            /** @description `BAD_REQUEST`: unreadable JSON, bad parameter or malformed UUID. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `UNAUTHENTICATED`: missing or invalid service token, operator identity or bearer token. `TOKEN_EXPIRED`, `TOKEN_INVALID`: the operator JWT is expired or invalid, including a missing or unknown `role` claim. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CALLER_NOT_ALLOWED`: the caller may not use this operation. `ROLE_FORBIDDEN`: an operator with the `VIEWER` role used a method other than `GET`. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `SLOT_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `SALE_ID_CONFLICT`: the same `saleId` with a different body. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` with `details`. */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `INTERNAL_ERROR`. */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `DEPENDENCY_UNAVAILABLE`: the database or a dependency does not answer. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
}
