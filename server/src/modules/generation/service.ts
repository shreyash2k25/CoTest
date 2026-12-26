import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import type { LlmProvider } from "../../providers/llm.js";
import { testCaseSchema, type TestCase } from "../../schemas/testCase.js";
import type { AuthUser } from "../auth/service.js";
import { getForm, type StoredForm } from "../crawler/service.js";
import { generateLlmBased } from "./llm/generate.js";
import { generateRuleBased } from "./rule/generate.js";
import { isValid } from "./validity.js";

async function insertCases(db: Db, runId: string, formId: string, form: StoredForm, cases: TestCase[]): Promise<number> {
  let invalid = 0;
  if (cases.length === 0) return invalid;

  const params: unknown[] = [];
  const tuples = cases.map((c, i) => {
    testCaseSchema.parse(c); // the generator must always honour the contract
    const valid = isValid(c, form);
    if (!valid) invalid++;
    params.push(runId, formId, i, c.source, c.category, c.description, JSON.stringify(c.steps), JSON.stringify(c.expected), valid);
    const n = i * 9;
    return `($${n + 1}, $${n + 2}, $${n + 3}, $${n + 4}, $${n + 5}, $${n + 6}, $${n + 7}, $${n + 8}, $${n + 9})`;
  });
  await db.query(
    `insert into test_cases (run_id, form_id, position, source, category, description, steps, expected, valid) values ${tuples.join(", ")}`,
    params,
  );
  return invalid;
}

export async function generate(
  db: Db,
  formId: string,
  user: AuthUser,
  method: "rule" | "llm",
  llmProvider?: LlmProvider,
) {
  const form = await getForm(db, formId, user);

  if (method === "rule") {
    const { cases, skipped } = generateRuleBased(form);
    const run = await db.query(
      "insert into generation_runs (form_id, user_id, method, status, skipped) values ($1, $2, $3, 'ok', $4) returning id",
      [formId, user.id, method, JSON.stringify(skipped)],
    );
    const runId: string = run.rows[0].id;
    const invalid = await insertCases(db, runId, formId, form, cases);
    return { runId, method, status: "ok" as const, created: cases.length, invalid, skipped };
  }

  if (!llmProvider) {
    throw new HttpError(503, "LLM generation is not configured: missing GROQ_API_KEY");
  }

  const result = await generateLlmBased(form, llmProvider);
  if (!result.ok) {
    const run = await db.query(
      "insert into generation_runs (form_id, user_id, method, status, error, model, duration_ms, skipped) values ($1, $2, $3, 'failed', $4, $5, $6, '[]') returning id",
      [formId, user.id, method, result.error, result.model, result.durationMs],
    );
    const runId: string = run.rows[0].id;
    return {
      runId,
      method,
      status: "failed" as const,
      created: 0,
      invalid: 0,
      skipped: [] as string[],
      error: result.error,
      model: result.model,
      durationMs: result.durationMs,
    };
  }

  const run = await db.query(
    "insert into generation_runs (form_id, user_id, method, status, model, duration_ms, skipped) values ($1, $2, $3, 'ok', $4, $5, $6) returning id",
    [formId, user.id, method, result.model, result.durationMs, JSON.stringify(result.skipped)],
  );
  const runId: string = run.rows[0].id;
  const invalid = await insertCases(db, runId, formId, form, result.cases);
  return {
    runId,
    method,
    status: "ok" as const,
    created: result.cases.length,
    invalid,
    skipped: result.skipped,
    model: result.model,
    durationMs: result.durationMs,
  };
}

// Every run for the form, newest first, with its cases in generation order.
export async function listTests(db: Db, formId: string, user: AuthUser) {
  await getForm(db, formId, user); // 404 unless the user may see this form
  const runs = (
    await db.query(
      `select id, method, status, error, model, duration_ms as "durationMs", skipped, created_at as "createdAt"
       from generation_runs where form_id = $1 order by created_at desc, id`,
      [formId],
    )
  ).rows;
  const cases = (
    await db.query(
      `select t.id, t.run_id as "runId", t.position, t.source, t.category, t.description, t.steps, t.expected, t.valid, t.status
       from test_cases t join generation_runs r on r.id = t.run_id
       where t.form_id = $1 order by r.created_at desc, r.id, t.position`,
      [formId],
    )
  ).rows;
  return { runs, cases };
}
