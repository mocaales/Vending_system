import path from "path";
import express from "express";
import cors from "cors";
import * as OpenApiValidator from "express-openapi-validator";
import swaggerUi from "swagger-ui-express";
import YAML from "yaml";
import { readFileSync } from "fs";
import { Pool } from "pg";
import { traceIdMiddleware } from "./core/trace";
import { errorHandler } from "./core/errors";
import { createHealthRouter } from "./core/health";
import { makeHeartbeatKeyHandler } from "./core/auth";
import { createHeartbeatRouter } from "./heartbeat/router";

export interface AppDeps {
  db: Pool;
  heartbeatApiKey: string;
  expectedServices: string[];
  downAfterSeconds: number;
  corsOrigins: string[];
  /** Nastavljivo zaradi testov z nadzorovano uro. */
  now?: () => Date;
}

const OPENAPI_PATH = path.join(__dirname, "..", "openapi.yaml");

export const loadOpenApi = (): Record<string, unknown> => {
  return YAML.parse(readFileSync(OPENAPI_PATH, "utf8")) as Record<string, unknown>;
};

export const createApp = (deps: AppDeps): express.Application => {
  const now = deps.now ?? (() => new Date());
  const app = express();

  app.disable("x-powered-by");
  app.use(traceIdMiddleware);

  // CORS: samo nasteti izvori, samo GET in POST (POST je omejen na /heartbeats).
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        cb(null, deps.corsOrigins.includes(origin));
      },
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Heartbeat-Key", "X-Trace-Id"],
    }),
  );

  app.use(express.json({ limit: "16kb" }));

  // Swagger UI in surova specifikacija.
  const spec = loadOpenApi();
  app.get("/openapi.json", (_req, res) => {
    res.json(spec);
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(spec));

  // Validator + preverjanje kljuca za operacije z `security: HeartbeatKey`.
  app.use(
    OpenApiValidator.middleware({
      apiSpec: OPENAPI_PATH,
      validateRequests: true,
      validateResponses: false,
      ignorePaths: /^\/(docs|openapi\.json)/,
      validateSecurity: {
        handlers: {
          HeartbeatKey: (req) => {
            const h = (req.headers["x-heartbeat-key"] as string | undefined) ?? "";
            // Ne primerjaj dolzine na tej ravni; constant-time prestrezimo spodaj.
            return h.length > 0;
          },
        },
      },
    }),
  );

  // Po validatorju: konstanten cas primerjave kljuca za POST /heartbeats.
  const keyGuard = makeHeartbeatKeyHandler(deps.heartbeatApiKey);
  app.post("/heartbeats", keyGuard);

  app.use(createHealthRouter(deps.db));
  app.use(
    createHeartbeatRouter({
      db: deps.db,
      expectedServices: deps.expectedServices,
      downAfterSeconds: deps.downAfterSeconds,
      now,
    }),
  );

  app.use(errorHandler);
  return app;
};
