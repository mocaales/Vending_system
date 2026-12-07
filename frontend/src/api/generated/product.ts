export interface paths {
    "/v1/categories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Categories
         * @description Seznam kategorij, razvrščen po imenu.
         */
        get: operations["list_categories_v1_categories_get"];
        put?: never;
        /**
         * Create Category
         * @description Ni idempotentno: vsak klic ustvari novo kategorijo.
         */
        post: operations["create_category_v1_categories_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/categories/{category_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Category */
        get: operations["get_category_v1_categories__category_id__get"];
        /**
         * Replace Category
         * @description Idempotentna zamenjava imena in opisa.
         */
        put: operations["replace_category_v1_categories__category_id__put"];
        post?: never;
        /**
         * Delete Category
         * @description Trajen izbris, samo če je ne uporablja noben izdelek; ponovitev vrne 404.
         */
        delete: operations["delete_category_v1_categories__category_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Products
         * @description Seznam izdelkov, razvrščen po nazivu; privzeto samo aktivni.
         */
        get: operations["list_products_v1_products_get"];
        put?: never;
        /**
         * Create Product
         * @description Ni idempotentno; nazivi izdelkov se lahko ponavljajo.
         */
        post: operations["create_product_v1_products_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/products/{product_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Product
         * @description Vrne tudi arhiviran izdelek (naziv za pretekle prodaje in alarme).
         */
        get: operations["get_product_v1_products__product_id__get"];
        /**
         * Replace Product
         * @description Idempotentna zamenjava; nova cena ne spremeni že zabeleženih prodaj.
         */
        put: operations["replace_product_v1_products__product_id__put"];
        post?: never;
        /**
         * Archive Product
         * @description Arhivacija (logični izbris). Pred tem Product vpraša Sales za odprte uskladitve.
         */
        delete: operations["archive_product_v1_products__product_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** CategoryIn */
        CategoryIn: {
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
        };
        /** CategoryOut */
        CategoryOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Name */
            name: string;
            /** Description */
            description: string | null;
        };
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
        /** Page[CategoryOut] */
        Page_CategoryOut_: {
            /** Items */
            items: components["schemas"]["CategoryOut"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /** Page[ProductOut] */
        Page_ProductOut_: {
            /** Items */
            items: components["schemas"]["ProductOut"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /**
         * ProductIn
         * @description Telo za ustvarjanje in zamenjavo izdelka; vsa polja so obvezna, `sku` ne obstaja.
         */
        ProductIn: {
            /** Name */
            name: string;
            /**
             * Categoryid
             * Format: uuid
             */
            categoryId: string;
            /** Referenceprice */
            referencePrice: string;
            /** Currency */
            currency: string;
            /** Weightgrams */
            weightGrams: number;
            /** Allergens */
            allergens: string[];
            /**
             * Imageurl
             * Format: uri
             */
            imageUrl: string;
        };
        /** ProductOut */
        ProductOut: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Name */
            name: string;
            /**
             * Categoryid
             * Format: uuid
             */
            categoryId: string;
            /** Categoryname */
            categoryName: string;
            /** Referenceprice */
            referencePrice: string;
            /** Currency */
            currency: string;
            /** Weightgrams */
            weightGrams: number;
            /** Allergens */
            allergens: string[];
            /** Imageurl */
            imageUrl: string;
            status: components["schemas"]["ProductStatus"];
        };
        /**
         * ProductStatus
         * @enum {string}
         */
        ProductStatus: "ACTIVE" | "ARCHIVED";
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    list_categories_v1_categories_get: {
        parameters: {
            query?: {
                q?: string | null;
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
                    "application/json": components["schemas"]["Page_CategoryOut_"];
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
    create_category_v1_categories_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryOut"];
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
            /** @description `CATEGORY_NAME_TAKEN`: another category already has this name. */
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
    get_category_v1_categories__category_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                category_id: string;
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
                    "application/json": components["schemas"]["CategoryOut"];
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
            /** @description `CATEGORY_NOT_FOUND`. */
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
    replace_category_v1_categories__category_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                category_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryOut"];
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
            /** @description `CATEGORY_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CATEGORY_NAME_TAKEN`: another category already has this name. */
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
    delete_category_v1_categories__category_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                category_id: string;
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
            /** @description `CATEGORY_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `CATEGORY_IN_USE`: a product (also archived) uses this category. */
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
    list_products_v1_products_get: {
        parameters: {
            query?: {
                q?: string | null;
                categoryId?: string | null;
                status?: components["schemas"]["ProductStatus"];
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
                    "application/json": components["schemas"]["Page_ProductOut_"];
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
    create_product_v1_products_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOut"];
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
            /** @description `VALIDATION_ERROR` or `REFERENCE_NOT_FOUND` (unknown category). */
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
    get_product_v1_products__product_id__get: {
        parameters: {
            query?: never;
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
                    "application/json": components["schemas"]["ProductOut"];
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
            /** @description `PRODUCT_NOT_FOUND`. */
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
    replace_product_v1_products__product_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                product_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOut"];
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
            /** @description `PRODUCT_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `PRODUCT_ARCHIVED`: an archived product cannot be changed. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `VALIDATION_ERROR` or `REFERENCE_NOT_FOUND` (unknown category). */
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
    archive_product_v1_products__product_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                product_id: string;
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
            /** @description `PRODUCT_NOT_FOUND`. */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description `PRODUCT_HAS_OPEN_RECONCILIATION`: a sale still needs reconciliation. */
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
