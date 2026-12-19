import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { createCrawlSchema } from "./schema.js";
import { getCrawl, startCrawl, type CrawlOptions } from "./service.js";

export function createCrawlerRouter(db: Db, options: CrawlOptions) {
  const router = Router();
  router.use(requireAuth(db));

  router.post("/", validate(createCrawlSchema), async (req, res) => {
    const crawl = await startCrawl(db, req.user!.id, req.body.url, options);
    res.status(202).json(crawl);
  });

  router.get("/:id", async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) throw new HttpError(404, "Crawl not found");
    res.json(await getCrawl(db, id.data, req.user!));
  });

  return router;
}
