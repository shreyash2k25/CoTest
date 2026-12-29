import { chromium } from "playwright";
import { env } from "../../config/env.js";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import type { AuthUser } from "../auth/service.js";
import { assertPublicUrl } from "../crawler/ssrf.js";
import { DEFAULT_CASE_TIMEOUT_MS, executeCases, type ExecutableCase } from "./run.js";

export type ExecutionOptions = {
  allowPrivate: boolean;
  caseTimeoutMs?: number;
};

export async function startExecution(db: Db, formId: string, user: AuthUser, options: ExecutionOptions) {
  const { rows: formRows } = await db.query(
    `select f.id, f.dom_id as "domId", f.form_index as "formIndex", p.url as "pageUrl", c.user_id as "ownerId"
     from forms f
     join pages p on p.id = f.page_id
     join crawls c on c.id = p.crawl_id
     where f.id = $1`,
    [formId],
  );
  const form = formRows[0];
  if (!form || (form.ownerId !== user.id && user.role !== "admin")) {
    throw new HttpError(404, "Form not found");
  }

  await assertPublicUrl(form.pageUrl, { allowPrivate: options.allowPrivate });

  // Only human-approved cases may ever execute.
  const { rows: caseRows } = await db.query(
    `select id, steps, expected
     from test_cases
     where form_id = $1 and status in ('accepted_unchanged', 'accepted_edited')
     order by created_at, position`,
    [formId],
  );
  const approved = caseRows as ExecutableCase[];

  const { rows: runRows } = await db.query(
    `insert into execution_runs (form_id, user_id, status, total_cases)
     values ($1, $2, 'running', $3)
     returning id, status, total_cases as "totalCases"`,
    [formId, user.id, approved.length],
  );
  const run = runRows[0] as { id: string; status: string; totalCases: number };

  if (approved.length === 0) {
    await db.query(
      `update execution_runs set status = 'done', finished_at = now() where id = $1`,
      [run.id],
    );
    return { ...run, status: "done" };
  }

  // shortcut: in-process execution; mirrors startCrawl.
  runExecutionInBackground(
    db,
    run.id,
    form.pageUrl,
    { domId: form.domId, formIndex: form.formIndex },
    approved,
    options.caseTimeoutMs ?? DEFAULT_CASE_TIMEOUT_MS,
  ).catch((err) => console.error("execution bookkeeping failed", err));

  return run;
}

async function runExecutionInBackground(
  db: Db,
  runId: string,
  pageUrl: string,
  formSelector: { domId: string | null; formIndex: number },
  cases: ExecutableCase[],
  timeoutMs: number,
) {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: env.CHROMIUM_EXECUTABLE_PATH });
    const results = await executeCases(browser, pageUrl, formSelector, cases, timeoutMs);

    let passed = 0;
    let failed = 0;
    let errored = 0;

    if (results.length > 0) {
      const params: unknown[] = [];
      const tuples = results.map((r, i) => {
        if (r.outcome === "pass") passed++;
        else if (r.outcome === "fail") failed++;
        else errored++;

        params.push(runId, r.testCaseId, r.outcome, r.message, r.durationMs);
        const n = i * 5;
        return `($${n + 1}, $${n + 2}, $${n + 3}, $${n + 4}, $${n + 5})`;
      });

      await db.query(
        `insert into execution_results (run_id, test_case_id, outcome, message, duration_ms) values ${tuples.join(", ")}`,
        params,
      );
    }

    await db.query(
      `update execution_runs
       set status = 'done', passed = $2, failed = $3, errored = $4, finished_at = now()
       where id = $1`,
      [runId, passed, failed, errored],
    );
  } catch (err) {
    const message = String((err as Error).message).split("\n")[0].slice(0, 300);
    await db.query(
      `update execution_runs set status = 'failed', error = $2, finished_at = now() where id = $1`,
      [runId, message],
    );
  } finally {
    await browser?.close().catch(() => {});
  }
}

export async function getExecution(db: Db, runId: string, user: AuthUser) {
  const { rows } = await db.query(
    `select id, form_id as "formId", user_id as "userId", status, error,
            total_cases as "totalCases", passed, failed, errored,
            created_at as "createdAt", finished_at as "finishedAt"
     from execution_runs
     where id = $1`,
    [runId],
  );
  const run = rows[0];
  if (!run || (run.userId !== user.id && user.role !== "admin")) {
    throw new HttpError(404, "Execution run not found");
  }

  const results = (
    await db.query(
      `select r.id, r.test_case_id as "testCaseId", r.outcome, r.message,
              r.duration_ms as "durationMs", r.screenshot_path as "screenshotPath",
              t.description, t.source, t.category
       from execution_results r
       join test_cases t on t.id = r.test_case_id
       where r.run_id = $1
       order by r.created_at, r.id`,
      [runId],
    )
  ).rows;

  return { ...run, results };
}
