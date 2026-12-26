import type { Step, TestCase } from "../../../schemas/testCase.js";
import type { StoredField, StoredForm } from "../../crawler/service.js";
import { dayAfter, dayBefore, emptyStep, isoDate, num, validStep } from "../values.js";

export type DraftCase = TestCase;

const MAX_CASES = 500;
const MAX_LENGTH_TO_TEST = 1000;
// Kinds with a rule below. Others (file, color, range, ...) are left to a human or the LLM.
const SUPPORTED = new Set(["text", "search", "email", "password", "number", "tel", "url", "date", "select", "textarea", "checkbox", "radio"]);
// Length rules only for plain text kinds: a too-short email would also be a format error, muddying the result.
const LENGTH_KINDS = new Set(["text", "search", "password", "textarea", "tel"]);

const name = (f: StoredField) => f.label ?? f.name ?? f.kind ?? "field";

// Simple attribute rules (type, required, min/max length, min/max). No AI: this is the baseline the LLM is compared against.
export function generateRuleBased(form: StoredForm): { cases: DraftCase[]; skipped: string[] } {
  const skipped: string[] = [];
  const submitField = form.fields.find((f) => f.kind === "submit" && f.locator);
  if (!submitField) return { cases: [], skipped: ["No submit button with a usable locator, so the form cannot be submitted"] };
  const submit: Step = { locator: submitField.locator!, action: "click" };

  const fields = form.fields.filter((f) => f.kind && SUPPORTED.has(f.kind));

  // Every required field gets a valid value in every case, so the field under test is the only thing that can fail.
  const baseline = new Map<string, Step>();
  const blocking: string[] = [];
  const radioGroups = new Set<string>();
  for (const f of fields.filter((x) => x.required)) {
    if (f.kind === "radio" && f.name) {
      if (radioGroups.has(f.name)) continue; // one radio per group is enough
      radioGroups.add(f.name);
    }
    const step = validStep(f);
    if (step) baseline.set(f.id, step);
    else blocking.push(name(f));
  }
  if (blocking.length > 0) {
    return { cases: [], skipped: [`Required field(s) that cannot be filled with a valid value: ${blocking.join(", ")}`] };
  }

  // Steps follow the form's own field order, with the field under test (`own`) in its natural place.
  const stepsWith = (f: StoredField | null, own: Step | null): Step[] => {
    const steps: Step[] = [];
    for (const g of fields) {
      const step = g.id === f?.id ? own : baseline.get(g.id);
      if (step) steps.push(step);
    }
    return [...steps, submit];
  };
  const cases: DraftCase[] = [];
  const add = (category: DraftCase["category"], description: string, steps: Step[], expected: DraftCase["expected"]) =>
    cases.push({ source: "rule", category, description, steps, expected });

  add(
    "valid",
    baseline.size > 0 ? "Submit with only the required fields filled with valid values" : "Submit with every optional field left empty",
    stepsWith(null, null),
    { type: "validation_error", not: true },
  );

  for (const f of fields) {
    if (!f.locator) {
      skipped.push(`"${name(f)}" has no usable locator and was not tested`);
      continue;
    }
    const error = { type: "validation_error", locator: f.locator } as const;
    const text = (input: string): Step => ({ locator: f.locator!, action: "fill", input });

    if (!f.required) {
      const step = validStep(f);
      if (step) {
        const what = step.action === "check" ? `Tick optional "${name(f)}"` : `Fill optional "${name(f)}" with the valid value "${step.input}"`;
        add("valid", `${what} and submit`, stepsWith(f, step), { type: "validation_error", not: true, locator: f.locator });
      }
    }

    if (f.required) {
      const clear = emptyStep(f);
      if (clear) add("required", `Leave required "${name(f)}" empty and submit`, stepsWith(f, clear), error);
    }

    if (f.kind && LENGTH_KINDS.has(f.kind)) {
      const filler = f.kind === "tel" ? "1" : "a";
      if (f.minLength !== null && f.minLength > 1) {
        const n = f.minLength - 1;
        add("min_length", `Enter ${n} characters in "${name(f)}" (minimum is ${f.minLength}) and submit`, stepsWith(f, text(filler.repeat(n))), error);
      }
      if (f.maxLength !== null) {
        if (f.maxLength <= MAX_LENGTH_TO_TEST) {
          const n = f.maxLength + 1;
          add("max_length", `Enter ${n} characters in "${name(f)}" (maximum is ${f.maxLength}) and submit`, stepsWith(f, text(filler.repeat(n))), error);
        } else {
          skipped.push(`"${name(f)}": maximum length ${f.maxLength} is too large to test`);
        }
      }
    }

    if (f.kind === "email") add("format", `Enter "not-an-email" in "${name(f)}" and submit`, stepsWith(f, text("not-an-email")), error);
    if (f.kind === "url") add("format", `Enter "not a url" in "${name(f)}" and submit`, stepsWith(f, text("not a url")), error);
    // A type="number" input refuses letters in the browser itself, so only text boxes that merely look numeric are tested.
    if (f.kind === "number" && f.type !== "number") add("format", `Enter "abc" in "${name(f)}" and submit`, stepsWith(f, text("abc")), error);

    if (f.kind === "number") {
      const [min, max] = [num(f.min), num(f.max)];
      if (min !== null) add("range", `Enter ${min - 1} in "${name(f)}" (minimum is ${min}) and submit`, stepsWith(f, text(String(min - 1))), error);
      if (max !== null) add("range", `Enter ${max + 1} in "${name(f)}" (maximum is ${max}) and submit`, stepsWith(f, text(String(max + 1))), error);
    }
    if (f.kind === "date" && f.type === "date") {
      const [min, max] = [isoDate(f.min), isoDate(f.max)];
      if (min) add("range", `Enter ${dayBefore(min)} in "${name(f)}" (earliest is ${min}) and submit`, stepsWith(f, text(dayBefore(min))), error);
      if (max) add("range", `Enter ${dayAfter(max)} in "${name(f)}" (latest is ${max}) and submit`, stepsWith(f, text(dayAfter(max))), error);
    }
  }

  if (cases.length > MAX_CASES) {
    skipped.push(`Stopped at ${MAX_CASES} cases; ${cases.length - MAX_CASES} more were not kept`);
    cases.length = MAX_CASES;
  }
  return { cases, skipped };
}
