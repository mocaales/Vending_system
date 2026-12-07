import jwt from "jsonwebtoken";
import { Request, Response, NextFunction, RequestHandler } from "express";
import { Pool } from "pg";
import { config } from "./config";
import { ApiError } from "./errors";
import { asyncHandler } from "./asyncHandler";

export const OPERATOR_ROLES = ["ADMIN", "VIEWER"] as const;
export type OperatorRole = (typeof OPERATOR_ROLES)[number];

export const isOperatorRole = (value: unknown): value is OperatorRole =>
  typeof value === "string" && (OPERATOR_ROLES as readonly string[]).includes(value);

export interface OperatorPayload {
  sub: string;
  name: string;
  email: string;
  role: OperatorRole;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export const signToken = (payload: OperatorPayload): string =>
  jwt.sign(payload, config.jwtSecret, {
    algorithm: "HS256",
    expiresIn: config.jwtExpiresInSeconds,
  });

export const verifyToken = (token: string): OperatorPayload => {
  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ["HS256"],
    }) as OperatorPayload;
    if (
      !decoded.sub ||
      !decoded.name ||
      !isOperatorRole(decoded.role) ||
      decoded.tokenVersion === undefined ||
      !decoded.iat ||
      !decoded.exp
    ) {
      throw new ApiError(401, "TOKEN_INVALID", "Invalid token.");
    }
    return decoded;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof jwt.TokenExpiredError)
      throw new ApiError(401, "TOKEN_EXPIRED", "Token expired.");
    throw new ApiError(401, "TOKEN_INVALID", "Invalid token.");
  }
};

export const sanitizeHeaders = (req: Request, _res: Response, next: NextFunction): void => {
  delete req.headers["x-operator-id"];
  delete req.headers["x-machine-id"];
  delete req.headers["x-service-token"];
  next();
};

const READ_METHODS = new Set(["GET", "HEAD"]);

export interface OperatorGuardOptions {
  /** Only ADMIN may pass, for every method (operator management). */
  adminOnly?: boolean;
  /** VIEWER may use non-read methods (own session and own password only). */
  allowViewerWrite?: boolean;
}

/** Role of the authenticated operator, as read from the database by requireOperator. */
export const operatorRole = (res: Response): OperatorRole | undefined => {
  const role: unknown = res.locals.operatorRole;
  return isOperatorRole(role) ? role : undefined;
};

/**
 * True while the account is ACTIVE and its token version and role still equal the token's.
 * The database is the authority; a revoked or changed account makes every old token invalid.
 */
export const isOperatorCurrent = async (db: Pool, payload: OperatorPayload): Promise<boolean> => {
  const result = await db.query(
    "SELECT id, status, token_version, role FROM operators WHERE id = $1",
    [payload.sub],
  );
  const operator = result.rows[0];
  return (
    !!operator &&
    operator.status === "ACTIVE" &&
    operator.token_version === payload.tokenVersion &&
    operator.role === payload.role
  );
};

/** Payload of the token the guard accepted. */
export const operatorPayload = (res: Response): OperatorPayload | undefined =>
  res.locals.operatorPayload as OperatorPayload | undefined;

/**
 * The only operator guard. Verifies the JWT, then reads status, token version and role from
 * the database on every request; the database role is the authority. VIEWER is read-only
 * (GET/HEAD) unless allowViewerWrite is set; adminOnly admits ADMIN only.
 */
export const requireOperator = (db: Pool, options: OperatorGuardOptions = {}): RequestHandler =>
  asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers["authorization"];
    if (!authHeader?.startsWith("Bearer ")) {
      next(new ApiError(401, "UNAUTHENTICATED", "Missing authorization header"));
      return;
    }

    const token = authHeader.slice(7);
    let payload: OperatorPayload;
    try {
      payload = verifyToken(token);
    } catch (err) {
      next(err);
      return;
    }

    if (!(await isOperatorCurrent(db, payload))) {
      next(new ApiError(401, "TOKEN_INVALID", "Token revoked or account inactive"));
      return;
    }

    // known before the role check, so a forbidden attempt is also in the audit trail (#158)
    res.locals.operatorPayload = payload;

    const role: OperatorRole = payload.role;
    const forbidden =
      (options.adminOnly && role !== "ADMIN") ||
      (role === "VIEWER" && !READ_METHODS.has(req.method) && !options.allowViewerWrite);
    if (forbidden) {
      next(new ApiError(403, "ROLE_FORBIDDEN", "Operator role does not allow this action"));
      return;
    }

    res.locals.operatorRole = role;
    req.headers["x-operator-id"] = payload.sub;
    req.headers["x-service-token"] = config.gatewayServiceToken;
    next();
  });

/** Operator management: ADMIN only. */
export const requireAdmin = (db: Pool): RequestHandler => requireOperator(db, { adminOnly: true });
