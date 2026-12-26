import { z } from "zod";

// Parsed once at boot: a bad value crashes startup instead of failing later.
const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  // Optional until T3 needs it; db/client.ts throws a clear error if it is used while unset.
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  // Hosted Postgres (Supabase) needs TLS; local and CI Postgres do not.
  // Signs login cookies. Generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  // Public sign-up is off by default: accounts are created with `npm run create-user`.
  ALLOW_REGISTRATION: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // The crawler refuses localhost/private addresses (SSRF guard). Turn on only to crawl a site running on your own machine.
  ALLOW_PRIVATE_CRAWL: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // Use an already-installed Chromium instead of Playwright's own download (Docker/hosting).
  CHROMIUM_EXECUTABLE_PATH: z.preprocess(emptyToUndefined, z.string().optional()),
  DATABASE_SSL: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // Optional: LLM generation (Groq) returns 503 when unset; rule-based generation still works without it.
  GROQ_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  GROQ_MODEL: z.preprocess(emptyToUndefined, z.string().default("openai/gpt-oss-120b")),
});

export const env = schema.parse(process.env);
