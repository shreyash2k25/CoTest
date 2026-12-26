import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import type { TestCase } from "../../schemas/testCase.js";
import type { AuthUser } from "../auth/service.js";
import { getForm } from "../crawler/service.js";
import { isValid } from "../generation/validity.js";
import type { ReviewDecisionInput, ReviewStatus } from "./schema.js";

export type ReviewQueueItem = {
  id: string;
  runId: string;
  formId: string;
  formDomId: string | null;
  pageUrl: string;
  position: number;
  source: "rule" | "llm";
  category: string;
  description: string;
  steps: TestCase["steps"];
  expected: TestCase["expected"];
  valid: boolean;
  status: ReviewStatus;
  reviewedAt: string | null;
  reviewMs: number | null;
  model: string | null;
  createdAt: string;
};

export async function listReviewCases(db: Db, user: AuthUser, status?: ReviewStatus): Promise<ReviewQueueItem[]> {
  const params: unknown[] = [];
  const clauses: string[] = [];

  if (user.role !== "admin") {
    params.push(user.id);
    clauses.push(`c.user_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    clauses.push(`t.status = $${params.length}`);
  }

  const where = clauses.length > 0 ? `where ${clauses.join(" and ")}` : "";
  const { rows } = await db.query(
    `select t.id, t.run_id as "runId", t.form_id as "formId", f.dom_id as "formDomId", p.url as "pageUrl",
            t.position, t.source, t.category, t.description, t.steps, t.expected, t.valid, t.status,
            t.reviewed_at as "reviewedAt", t.review_ms as "reviewMs", r.model, t.created_at as "createdAt"
     from test_cases t
     join generation_runs r on r.id = t.run_id
     join forms f on f.id = t.form_id
     join pages p on p.id = f.page_id
     join crawls c on c.id = p.crawl_id
     ${where}
     order by r.created_at desc, r.id, t.position`,
    params,
  );
  return rows as ReviewQueueItem[];
}

export async function decideReviewCase(db: Db, testCaseId: string, user: AuthUser, input: ReviewDecisionInput) {
  const { rows } = await db.query(
    `select t.id, t.form_id as "formId", t.source, t.status, c.user_id as "ownerId"
     from test_cases t
     join forms f on f.id = t.form_id
     join pages p on p.id = f.page_id
     join crawls c on c.id = p.crawl_id
     where t.id = $1`,
    [testCaseId],
  );
  const existing = rows[0];
  if (!existing || (existing.ownerId !== user.id && user.role !== "admin")) {
    throw new HttpError(404, "Test case not found");
  }

  if (existing.status !== "pending") {
    throw new HttpError(409, `Test case already reviewed (${existing.status})`);
  }

  if (input.decision === "edit") {
    const form = await getForm(db, existing.formId, user);
    const valid = isValid(
      {
        source: existing.source,
        category: input.category,
        description: input.description,
        steps: input.steps,
        expected: input.expected,
      },
      form,
    );

    const updated = await db.query(
      `update test_cases
       set category = $2,
           description = $3,
           steps = $4,
           expected = $5,
           valid = $6,
           status = 'accepted_edited',
           reviewed_at = now(),
           review_ms = $7,
           reviewed_by = $8
       where id = $1 and status = 'pending'
       returning id, status, valid, category, description, steps, expected,
                 reviewed_at as "reviewedAt", review_ms as "reviewMs"`,
      [
        testCaseId,
        input.category,
        input.description,
        JSON.stringify(input.steps),
        JSON.stringify(input.expected),
        valid,
        input.reviewMs,
        user.id,
      ],
    );
    if (updated.rows.length === 0) {
      throw new HttpError(409, "Test case already reviewed");
    }
    return updated.rows[0];
  }

  const nextStatus: ReviewStatus = input.decision === "accept" ? "accepted_unchanged" : "rejected";
  const updated = await db.query(
    `update test_cases
     set status = $2,
         reviewed_at = now(),
         review_ms = $3,
         reviewed_by = $4
     where id = $1 and status = 'pending'
     returning id, status, valid, category, description, steps, expected,
               reviewed_at as "reviewedAt", review_ms as "reviewMs"`,
    [testCaseId, nextStatus, input.reviewMs, user.id],
  );
  if (updated.rows.length === 0) {
    throw new HttpError(409, "Test case already reviewed");
  }
  return updated.rows[0];
}
