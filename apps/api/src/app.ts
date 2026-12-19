import cors from "cors";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { getEnv } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFound } from "./middlewares/not-found.js";
import { buildApiRouter } from "./routes/api.js";

interface AppOptions {
  authMiddleware?: RequestHandler;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const env = getEnv();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"] }));
  app.use(express.json({ limit: "100kb" }));
  app.use(pinoHttp({ logger, redact: ["req.headers.authorization"] }));
  app.use("/api", buildApiRouter(options.authMiddleware));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
