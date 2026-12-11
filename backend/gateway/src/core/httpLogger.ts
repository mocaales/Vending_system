import { Request, Response, NextFunction } from "express";
import { logger } from "./logger";

// Poti, ki jih zdravniški pregledi in dokumentacija "zasujejo"; na INFO jih skrijemo.
const QUIET = /^\/(health|openapi\.json)/;

/**
 * Middleware, ki po zaključku zahteve zapiše kratko dostopno vrstico
 * (<METHOD> <pot> -> <status> (<ms> ms)) na primernem nivoju.
 */
export const httpAccessLog = (req: Request, res: Response, next: NextFunction): void => {
  const start = Date.now();
  res.on("finish", () => {
    const quiet = QUIET.test(req.path);
    const ms = Date.now() - start;
    const status = res.statusCode;
    const level = status >= 500 ? "error" : status >= 400 ? "warn" : quiet ? "debug" : "info";
    const path = req.path; // brez query stringa
    logger[level]("gateway.http", `${req.method} ${path} -> ${status} (${ms} ms)`);
  });
  next();
};
