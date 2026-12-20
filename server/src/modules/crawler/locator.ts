import type { Page } from "playwright";
import type { Locator } from "./classify.js";

// Anything that can start a lookup: a Page, or a Locator for one form so lookups stay inside it.
type Scope = Pick<Page, "getByLabel" | "getByRole" | "getByPlaceholder" | "locator">;

// Turns a stored descriptor into a Playwright locator. The executor (T13) uses the same function.
export function resolveLocator(scope: Scope, loc: Locator) {
  switch (loc.by) {
    case "label":
      return scope.getByLabel(loc.value, { exact: loc.exact });
    case "placeholder":
      return scope.getByPlaceholder(loc.value, { exact: loc.exact });
    case "role":
      return scope.getByRole(loc.role, { name: loc.name, exact: loc.exact });
    case "css":
      return scope.locator(loc.value);
  }
}
