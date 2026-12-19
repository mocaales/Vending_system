import { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "crypto";
import { ApiError } from "./errors";

/**
 * Ustvari middleware, ki pri klicih, oznacenih z `security: HeartbeatKey`,
 * primerja glavo X-Heartbeat-Key s pricakovano vrednostjo v konstantnem casu.
 * Napacen ali manjkajoc kljuc vrne 401 UNAUTHENTICATED.
 */
export const makeHeartbeatKeyHandler = (expected: string) => {
  const expectedBuf = Buffer.from(expected, "utf8");
  return (req: Request, _res: Response, next: NextFunction): void => {
    const got = (req.headers["x-heartbeat-key"] as string | undefined) ?? "";
    const gotBuf = Buffer.from(got, "utf8");
    if (gotBuf.length === expectedBuf.length && timingSafeEqual(gotBuf, expectedBuf)) {
      next();
      return;
    }
    next(new ApiError(401, "UNAUTHENTICATED", "Missing or invalid X-Heartbeat-Key"));
  };
};
