import type { Browser, Page } from "playwright";
import type { Assertion, Step } from "../../schemas/testCase.js";
import { resolveLocator } from "../crawler/locator.js";
import { evaluateAssertion } from "./assertions.js";

export type CaseOutcome = "pass" | "fail" | "error";

export type ExecutableCase = {
  id: string;
  steps: Step[];
  expected: Assertion;
};

export type ExecutedCaseResult = {
  testCaseId: string;
  outcome: CaseOutcome;
  message: string;
  durationMs: number;
};

export const DEFAULT_CASE_TIMEOUT_MS = 10_000;

function formatError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.split("\n")[0].slice(0, 400);
}

async function runSingleCase(
  browser: Browser,
  pageUrl: string,
  formSelector: { domId: string | null; formIndex: number },
  testCase: ExecutableCase,
  timeoutMs: number,
): Promise<ExecutedCaseResult> {
  const started = Date.now();
  const context = await browser.newContext();
  let page: Page | undefined;

  try {
    page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);

    await page.goto(pageUrl, { waitUntil: "load", timeout: timeoutMs });
    const initialUrl = page.url();

    const scope = formSelector.domId
      ? page.locator(`form#${formSelector.domId}`)
      : page.locator("form").nth(formSelector.formIndex);

    await scope.waitFor({ state: "attached", timeout: timeoutMs });

    for (const step of testCase.steps) {
      const target = resolveLocator(scope, step.locator);
      switch (step.action) {
        case "fill":
          await target.fill(step.input ?? "", { timeout: timeoutMs });
          break;
        case "select":
          await target.selectOption(step.input ?? "", { timeout: timeoutMs });
          break;
        case "check":
          await target.check({ timeout: timeoutMs });
          break;
        case "uncheck":
          await target.uncheck({ timeout: timeoutMs });
          break;
        case "click":
          await target.click({ timeout: timeoutMs });
          break;
      }
    }

    // Give navigation / client-side validation a brief moment to settle.
    await page.waitForLoadState("load", { timeout: Math.min(timeoutMs, 2000) }).catch(() => {});
    await page.waitForTimeout(250);
    await page.waitForLoadState("domcontentloaded", { timeout: Math.min(timeoutMs, 2000) }).catch(() => {});

    const assertion = await evaluateAssertion(page, scope, testCase.expected, initialUrl, timeoutMs);
    return {
      testCaseId: testCase.id,
      outcome: assertion.passed ? "pass" : "fail",
      message: assertion.message,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    // Pipeline failures (locator not found, timeout, navigation crash) are always 'error', never 'fail'.
    return {
      testCaseId: testCase.id,
      outcome: "error",
      message: formatError(err),
      durationMs: Date.now() - started,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

// Runs each case independently so one crash or timeout never aborts the rest of the run.
export async function executeCases(
  browser: Browser,
  pageUrl: string,
  formSelector: { domId: string | null; formIndex: number },
  cases: ExecutableCase[],
  timeoutMs = DEFAULT_CASE_TIMEOUT_MS,
): Promise<ExecutedCaseResult[]> {
  const results: ExecutedCaseResult[] = [];
  for (const c of cases) {
    results.push(await runSingleCase(browser, pageUrl, formSelector, c, timeoutMs));
  }
  return results;
}
