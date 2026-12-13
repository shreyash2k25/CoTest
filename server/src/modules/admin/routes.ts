import { Router } from "express";
import type { Db } from "../../db/types.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";

// Every route here is admin-only. T17 adds the real admin features.
export function createAdminRouter(db: Db) {
  const router = Router();
  router.use(requireAuth(db), requireRole("admin"));
  router.get("/ping", (_req, res) => {
    res.json({ ok: true });
  });
  return router;
}
