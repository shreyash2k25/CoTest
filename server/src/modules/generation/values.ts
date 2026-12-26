import type { StoredField } from "../crawler/service.js";
import type { Step } from "../../schemas/testCase.js";

const num = (s: string | null): number | null => (s !== null && s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : null);

const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
// Accepts only real calendar dates written YYYY-MM-DD.
export const isoDate = (s: string | null): string | null =>
  s && /^\d{4}-\d{2}-\d{2}$/.test(s) && shiftDay(s, 0) === s ? s : null;
export const dayBefore = (iso: string) => shiftDay(iso, -1);
export const dayAfter = (iso: string) => shiftDay(iso, 1);
export { num };

// Free text can be padded or cut to fit minlength/maxlength.
function fit(base: string, f: StoredField): string | null {
  let s = base;
  if (f.minLength !== null && s.length < f.minLength) s += "a".repeat(f.minLength - s.length);
  if (f.maxLength !== null && s.length > f.maxLength) s = s.slice(0, f.maxLength);
  return f.minLength !== null && s.length < f.minLength ? null : s;
}

// Formatted values (email, phone, url) cannot be padded or cut without breaking the format.
function within(base: string, f: StoredField): string | null {
  const ok = (f.minLength === null || base.length >= f.minLength) && (f.maxLength === null || base.length <= f.maxLength);
  return ok ? base : null;
}

const PATTERN_KINDS = new Set(["text", "search", "email", "password", "tel", "url"]);

// A value the field should accept, or null when we cannot safely invent one (e.g. it has a pattern).
export function validValue(f: StoredField): string | null {
  if (f.pattern && f.kind && PATTERN_KINDS.has(f.kind)) return null;
  switch (f.kind) {
    case "text":
    case "search":
    case "textarea":
      return fit("Sample text", f);
    case "password":
      return fit("Passw0rd!123", f);
    case "email":
      return within("tester@example.com", f);
    case "tel":
      return within("9800000000", f);
    case "url":
      return within("https://example.com", f);
    case "number":
      return String(num(f.min) ?? num(f.max) ?? 10);
    case "date":
      return f.type === "date" ? (isoDate(f.min) ?? isoDate(f.max) ?? "2000-01-31") : null;
    case "select":
      return f.options?.find((o) => o.value !== "")?.value ?? null;
    default:
      return null;
  }
}

// The step that puts a valid value into the field, or null if that is not possible.
export function validStep(f: StoredField): Step | null {
  if (!f.locator) return null;
  if (f.kind === "checkbox" || f.kind === "radio") return { locator: f.locator, action: "check" };
  const input = validValue(f);
  if (input === null) return null;
  return { locator: f.locator, action: f.kind === "select" ? "select" : "fill", input };
}

// The step that leaves the field empty, or null when a browser offers no way to do that (radio groups).
export function emptyStep(f: StoredField): Step | null {
  if (!f.locator) return null;
  if (f.kind === "checkbox") return { locator: f.locator, action: "uncheck" };
  if (f.kind === "select") return f.options?.some((o) => o.value === "") ? { locator: f.locator, action: "select", input: "" } : null;
  if (f.kind === "radio") return null;
  return { locator: f.locator, action: "fill", input: "" };
}
