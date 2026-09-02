import type { ErrorRequestHandler } from "express";
import { logger } from "../config/logger.js";
import { AppError } from "../utils/app-error.js";

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const known = error instanceof AppError;
  const status = known ? error.status : 500;
  const code = known ? error.code : "INTERNAL_ERROR";
  const message = known ? error.message : "An unexpected error occurred";

  if (status >= 500) {
    logger.error({ err: error, method: req.method, path: req.path }, "Request failed");
  }

  res.status(status).json({
    error: {
      code,
      message,
      ...(known && error.details !== undefined ? { details: error.details } : {})
    }
  });
};
