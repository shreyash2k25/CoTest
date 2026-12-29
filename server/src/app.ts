import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import express from "express";
import type { Db } from "./db/types.js";
import { errorHandler } from "./middleware/error.js";
import { createAdminRouter } from "./modules/admin/routes.js";
import { createAuthRouter } from "./modules/auth/routes.js";
import { createCrawlerRouter } from "./modules/crawler/routes.js";
import { createExecutionRouter } from "./modules/execution/routes.js";
import { createGenerationRouter } from "./modules/generation/routes.js";
import { createReviewRouter } from "./modules/review/routes.js";
import { createGroqProvider, type LlmProvider } from "./providers/llm.js";

// Built from a factory so tests can inject a schema-scoped database connection or fake LLM provider.
export function createApp(
  db: Db,
  options: { allowRegistration?: boolean; allowPrivateCrawl?: boolean; llmProvider?: LlmProvider | null } = {},
) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());

  const llmProvider =
    options.llmProvider === null
      ? undefined
      : (options.llmProvider ?? (env.GROQ_API_KEY ? createGroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL) : undefined));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.use("/api/auth", createAuthRouter(db, options.allowRegistration ?? env.ALLOW_REGISTRATION));
  app.use("/api/admin", createAdminRouter(db));
  app.use("/api/forms", createGenerationRouter(db, { llmProvider }));
  app.use("/api/review", createReviewRouter(db));
  app.use(
    "/api/executions",
    createExecutionRouter(db, { allowPrivate: options.allowPrivateCrawl ?? env.ALLOW_PRIVATE_CRAWL }),
  );
  app.use("/api/crawls", createCrawlerRouter(db, { allowPrivate: options.allowPrivateCrawl ?? env.ALLOW_PRIVATE_CRAWL }));

  app.use(errorHandler);
  return app;
}
