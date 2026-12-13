import type { RequestHandler } from "express";
import { z } from "zod";

// Parses req.body with the schema; handlers only ever see the cleaned, typed result.
export const validate =
  (schema: z.ZodType): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "Validation failed", fields: z.flattenError(result.error).fieldErrors });
      return;
    }
    req.body = result.data;
    next();
  };
