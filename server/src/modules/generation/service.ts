import type { Db } from "../../db/types.js";
import { testCaseSchema } from "../../schemas/testCase.js";
import type { AuthUser } from "../auth/service.js";
import { getForm } from "../crawler/service.js";
import { generateRuleBased } from "./rule/generate.js";
import { isValid } from "./validity.js";

export async function generate(db: Db, formId: string, user: AuthUser, method: "rule") {
  const form = await getForm(db, formId, user);
  const { cases, skipped } = generateRuleBased(form);

  const run = await db.query("insert into generation_runs (form_id, user_id, method, skipped) values ($1, $2, $3, $4) returning id", [
    formId,
    user.id,
    method,
    JSON.stringify(skipped),
  ]);
  const runId: string = run.rows[0].id;

  let invalid = 0;
  if (cases.length > 0) {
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
  }
  return { runId, method, created: cases.length, invalid, skipped };
}

// Every run for the form, newest first, with its cases in generation order.
export async function listTests(db: Db, formId: string, user: AuthUser) {
  await getForm(db, formId, user); // 404 unless the user may see this form
  const runs = (
    await db.query(
      `select id, method, skipped, created_at as "createdAt" from generation_runs where form_id = $1 order by created_at desc, id`,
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
