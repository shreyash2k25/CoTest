import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { reviewDecisionSchema, reviewListQuerySchema } from "./schema.js";
import { decideReviewCase, listReviewCases } from "./service.js";

export function createReviewRouter(db: Db) {
  const router = Router();
  router.use(requireAuth(db));

  const caseId = (raw: string) => {
    const id = z.uuid().safeParse(raw);
    if (!id.success) throw new HttpError(404, "Test case not found");
    return id.data;
  };

  router.get("/", async (req, res) => {
    const parsed = reviewListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new HttpError(400, "Invalid review status filter");
    }
    const cases = await listReviewCases(db, req.user!, parsed.data.status);
    res.json({ cases });
  });

  router.post("/:testCaseId/decision", validate(reviewDecisionSchema), async (req, res) => {
    const updated = await decideReviewCase(db, caseId(req.params.testCaseId), req.user!, req.body);
    res.json(updated);
  });

  return router;
}
