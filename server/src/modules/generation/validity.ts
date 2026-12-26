import type { Locator, TestCase } from "../../schemas/testCase.js";
import type { StoredForm } from "../crawler/service.js";

// Canonical text for a locator, so the same target compares equal however its JSON was ordered.
export function locatorKey(l: Locator): string {
  switch (l.by) {
    case "role":
      return `role|${l.role}|${l.name}`;
    case "css":
      return `css|${l.value}`;
    default:
      return `${l.by}|${l.value}`;
  }
}

// Metric A: a case is valid when every locator it uses points at a field that exists in the crawled form.
export function isValid(testCase: TestCase, form: StoredForm): boolean {
  const known = new Set(form.fields.flatMap((f) => (f.locator ? [locatorKey(f.locator)] : [])));
  const used = [...testCase.steps.map((s) => s.locator), ...(testCase.expected.locator ? [testCase.expected.locator] : [])];
  return used.every((l) => known.has(locatorKey(l)));
}
