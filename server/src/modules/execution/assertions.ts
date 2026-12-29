import type { Locator as PwLocator, Page } from "playwright";
import type { Assertion } from "../../schemas/testCase.js";
import { resolveLocator } from "../crawler/locator.js";

export type AssertionResult = {
  passed: boolean;
  message: string;
};

type Scope = Page | PwLocator;

async function hasValidationError(scope: Scope, assertion: Assertion, timeoutMs: number): Promise<boolean> {
  if (assertion.locator) {
    const target = resolveLocator(scope, assertion.locator);
    // Wait for element to exist; if missing/ambiguous, throw so the caller records 'error', not 'fail'.
    await target.waitFor({ state: "attached", timeout: timeoutMs });
    const invalid = await target.evaluate((el) => {
      const ctrl = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      if (typeof ctrl.checkValidity === "function" && !ctrl.checkValidity()) return true;
      return el.getAttribute("aria-invalid") === "true";
    });
    return invalid;
  }

  // Form-wide check: native HTML5 invalid control, or a visible alert/error message.
  // If the form navigated away (scope gone), no validation error blocked submission -> false (fail, not error).
  try {
    const scopeCount = await scope.locator("xpath=.").count();
    if (scopeCount === 0) return false;
    const invalidCount = await scope.locator(":invalid").count();
    if (invalidCount > 0) return true;
    const alertCount = await scope.locator('[role="alert"], .error, .field-error, [aria-invalid="true"]').count();
    return alertCount > 0;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/Execution context was destroyed|Target closed/i.test(msg)) return false;
    throw err;
  }
}

export async function evaluateAssertion(
  page: Page,
  scope: Scope,
  assertion: Assertion,
  initialUrl: string,
  timeoutMs: number,
): Promise<AssertionResult> {
  const negate = Boolean(assertion.not);
  let actual = false;
  let detail = "";

  switch (assertion.type) {
    case "validation_error": {
      actual = await hasValidationError(scope, assertion, timeoutMs);
      detail = actual ? "validation error detected" : "no validation error detected";
      break;
    }
    case "redirect": {
      const currentUrl = page.url();
      if (assertion.value) {
        actual = currentUrl !== initialUrl && currentUrl.includes(assertion.value);
        detail = `url is ${currentUrl} (expected redirect containing ${assertion.value})`;
      } else {
        actual = currentUrl !== initialUrl;
        detail = actual ? `redirected to ${currentUrl}` : `stayed on ${currentUrl}`;
      }
      break;
    }
    case "visible": {
      if (!assertion.locator) throw new Error("Assertion 'visible' requires a locator");
      const target = resolveLocator(scope, assertion.locator);
      await target.waitFor({ state: "attached", timeout: timeoutMs });
      actual = await target.isVisible();
      detail = actual ? "element is visible" : "element is not visible";
      break;
    }
    case "hidden": {
      if (!assertion.locator) throw new Error("Assertion 'hidden' requires a locator");
      const target = resolveLocator(scope, assertion.locator);
      actual = !(await target.isVisible());
      detail = actual ? "element is hidden" : "element is visible";
      break;
    }
    case "enabled": {
      if (!assertion.locator) throw new Error("Assertion 'enabled' requires a locator");
      const target = resolveLocator(scope, assertion.locator);
      await target.waitFor({ state: "attached", timeout: timeoutMs });
      actual = await target.isEnabled();
      detail = actual ? "element is enabled" : "element is disabled";
      break;
    }
    case "disabled": {
      if (!assertion.locator) throw new Error("Assertion 'disabled' requires a locator");
      const target = resolveLocator(scope, assertion.locator);
      await target.waitFor({ state: "attached", timeout: timeoutMs });
      actual = await target.isDisabled();
      detail = actual ? "element is disabled" : "element is enabled";
      break;
    }
  }

  const passed = negate ? !actual : actual;
  return {
    passed,
    message: passed
      ? detail
      : `Expected ${negate ? "not " : ""}${assertion.type}, got: ${detail}`,
  };
}
