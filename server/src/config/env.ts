import { z } from "zod";

// Parsed once at boot: a bad value crashes startup instead of failing later.
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
});

export const env = schema.parse(process.env);
