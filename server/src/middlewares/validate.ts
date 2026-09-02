import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../utils/app-error.js";

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    const result: NonNullable<typeof req.validated> = {};
    const issues: unknown[] = [];

    for (const key of ["body", "query", "params"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const parsed = schema.safeParse(req[key]);
      if (!parsed.success) {
        issues.push(...parsed.error.issues.map((issue) => ({
          path: [key, ...issue.path].join("."),
          message: issue.message
        })));
      } else {
        result[key] = parsed.data;
      }
    }

    if (issues.length > 0) {
      next(new AppError(400, "VALIDATION_ERROR", "Invalid request", issues));
      return;
    }

    req.validated = result;
    next();
  };
}
