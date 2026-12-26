import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import type { LlmProvider } from "../../providers/llm.js";
import { generateSchema } from "./schema.js";
import { generate, listTests } from "./service.js";

export function createGenerationRouter(db: Db, options: { llmProvider?: LlmProvider } = {}) {
  const router = Router();
  router.use(requireAuth(db));

  const formId = (raw: string) => {
    const id = z.uuid().safeParse(raw);
    if (!id.success) throw new HttpError(404, "Form not found");
    return id.data;
  };

  router.post("/:formId/generate", validate(generateSchema), async (req, res) => {
    res.status(201).json(await generate(db, formId(req.params.formId), req.user!, req.body.method, options.llmProvider));
  });

  router.get("/:formId/tests", async (req, res) => {
    res.json(await listTests(db, formId(req.params.formId), req.user!));
  });

  return router;
}
