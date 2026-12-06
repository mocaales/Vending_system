import { Router, Request, Response, NextFunction } from "express";
import { Pool } from "pg";
import { requireAdmin, isOperatorRole, OperatorRole } from "../core/jwt";
import { ApiError } from "../core/errors";
import { asyncHandler } from "../core/asyncHandler";
import { uuidParam } from "../core/params";
import {
  listOperators,
  getOperator,
  createOperator,
  updateOperator,
  deactivateOperator,
  resetOperatorPassword,
} from "./service";

const parsePagination = (query: Record<string, unknown>) => {
  const limit = Math.min(parseInt(String(query.limit ?? "50"), 10) || 50, 200);
  const offset = parseInt(String(query.offset ?? "0"), 10) || 0;
  return { limit, offset };
};

const validatePassword = (password: unknown, field = "password"): string => {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new ApiError(422, "VALIDATION_ERROR", `${field} must be 12–128 characters`, [
      { field, issue: "must be 12–128 characters" },
    ]);
  }
  return password;
};

/** Optional role; undefined means "not given". The OpenAPI enum rejects it first; this is the backstop. */
const parseRole = (role: unknown): OperatorRole | undefined => {
  if (role === undefined) return undefined;
  if (!isOperatorRole(role)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Invalid role", [
      { field: "role", issue: "must be ADMIN or VIEWER" },
    ]);
  }
  return role;
};

export const createOperatorsRouter = (db: Pool): Router => {
  const router = Router();
  // Operator management is ADMIN only, for every method.
  const auth = requireAdmin(db);

  router.param("id", uuidParam);

  router.get(
    "/api/v1/operators",
    auth,
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
      const raw = req.query.status;
      if (
        raw !== undefined &&
        (typeof raw !== "string" || !["ACTIVE", "DEACTIVATED"].includes(raw))
      ) {
        return next(
          new ApiError(422, "VALIDATION_ERROR", "Invalid status filter", [
            { field: "status", issue: "must be ACTIVE or DEACTIVATED" },
          ]),
        );
      }
      const status = raw as string | undefined;
      res.json(await listOperators(db, status, limit, offset));
    }),
  );

  router.get(
    "/api/v1/operators/:id",
    auth,
    asyncHandler(async (req: Request, res: Response) => {
      res.json(await getOperator(db, req.params.id));
    }),
  );

  router.post(
    "/api/v1/operators",
    auth,
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      const { email, name, password, role } = req.body ?? {};
      if (!email || !name || !password) {
        return next(
          new ApiError(422, "VALIDATION_ERROR", "email, name and password are required", [
            ...(!email ? [{ field: "email", issue: "required" }] : []),
            ...(!name ? [{ field: "name", issue: "required" }] : []),
            ...(!password ? [{ field: "password", issue: "required" }] : []),
          ]),
        );
      }
      validatePassword(password);
      const operator = await createOperator(
        db,
        String(email),
        String(name),
        String(password),
        parseRole(role) ?? "VIEWER",
      );
      res.status(201).json(operator);
    }),
  );

  router.put(
    "/api/v1/operators/:id",
    auth,
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      const { email, name, role } = req.body ?? {};
      if (!email || !name) {
        return next(
          new ApiError(422, "VALIDATION_ERROR", "email and name are required", [
            ...(!email ? [{ field: "email", issue: "required" }] : []),
            ...(!name ? [{ field: "name", issue: "required" }] : []),
          ]),
        );
      }
      res.json(
        await updateOperator(db, req.params.id, String(email), String(name), parseRole(role)),
      );
    }),
  );

  router.delete(
    "/api/v1/operators/:id",
    auth,
    asyncHandler(async (req: Request, res: Response) => {
      await deactivateOperator(db, req.params.id, req.headers["x-operator-id"] as string);
      res.status(204).send();
    }),
  );

  router.put(
    "/api/v1/operators/:id/password",
    auth,
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      const { newPassword } = req.body ?? {};
      if (!newPassword) {
        return next(
          new ApiError(422, "VALIDATION_ERROR", "newPassword is required", [
            { field: "newPassword", issue: "required" },
          ]),
        );
      }
      validatePassword(newPassword, "newPassword");
      await resetOperatorPassword(
        db,
        req.params.id,
        req.headers["x-operator-id"] as string,
        String(newPassword),
      );
      res.status(204).send();
    }),
  );

  return router;
};
