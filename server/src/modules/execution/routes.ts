import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { getExecution, startExecution, type ExecutionOptions } from "./service.js";

const startExecutionSchema = z.object({
  formId: z.uuid(),
});

export function createExecutionRouter(db: Db, options: ExecutionOptions) {
  const router = Router();
  router.use(requireAuth(db));

  const idParam = (raw: string) => {
    const parsed = z.uuid().safeParse(raw);
    if (!parsed.success) throw new HttpError(404, "Execution run not found");
    return parsed.data;
  };

  router.post("/", validate(startExecutionSchema), async (req, res) => {
    const run = await startExecution(db, req.body.formId, req.user!, options);
    res.status(202).json(run);
  });

  router.get("/:runId", async (req, res) => {
    res.json(await getExecution(db, idParam(req.params.runId), req.user!));
  });

  return router;
}
