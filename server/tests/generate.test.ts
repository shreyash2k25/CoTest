import { describe, expect, it } from "vitest";
import { classifyForm } from "../src/modules/crawler/classify.js";
import type { ExtractedField } from "../src/modules/crawler/extract.js";
import type { StoredField, StoredForm } from "../src/modules/crawler/service.js";
import { generateRuleBased } from "../src/modules/generation/rule/generate.js";
import { isValid, locatorKey } from "../src/modules/generation/validity.js";
import { testCaseSchema } from "../src/schemas/testCase.js";
import { field } from "./helpers/seed.js";

// Builds a StoredForm the way a crawl would: classify, then attach ids.
function formOf(fields: ExtractedField[]): StoredForm {
  const classes = classifyForm(fields);
  return {
    id: "f1", domId: "t", pageId: "p1",
    fields: fields.map((f, i): StoredField => ({
      id: `id${i}`, position: i, tag: f.tag, type: f.type, name: f.name, label: f.label, value: f.value, required: f.required,
      minLength: f.minlength, maxLength: f.maxlength, min: f.min, max: f.max, pattern: f.pattern, options: f.options,
      kind: classes[i].kind, locator: classes[i].locator, confidence: classes[i].confidence,
    })),
  };
}

const submit = field({ tag: "button", type: "submit", label: "Sign in" });
const email = field({ type: "email", label: "Email", name: "email", required: true });
const password = field({ type: "password", label: "Password", name: "pw", required: true, minlength: 8, maxlength: 64 });

describe("generateRuleBased: a login-style form", () => {
  const form = formOf([email, password, field({ type: "number", label: "Age", name: "age", min: "18", max: "120" }), field({ type: "checkbox", label: "Subscribe", name: "sub", value: "y" }), submit]);
  const { cases, skipped } = generateRuleBased(form);

  it("produces exactly the expected categories, in field order", () => {
    expect(skipped).toEqual([]);
    expect(cases.map((c) => c.category)).toEqual([
      "valid", // required fields valid
      "required", "format", // email
      "required", "min_length", "max_length", // password
      "valid", "range", "range", // age (optional)
      "valid", // subscribe (optional)
    ]);
  });

  it("describes each case in plain words", () => {
    expect(cases.map((c) => c.description)).toEqual([
      "Submit with only the required fields filled with valid values",
      'Leave required "Email" empty and submit',
      'Enter "not-an-email" in "Email" and submit',
      'Leave required "Password" empty and submit',
      'Enter 7 characters in "Password" (minimum is 8) and submit',
      'Enter 65 characters in "Password" (maximum is 64) and submit',
      'Fill optional "Age" with the valid value "18" and submit',
      'Enter 17 in "Age" (minimum is 18) and submit',
      'Enter 121 in "Age" (maximum is 120) and submit',
      'Tick optional "Subscribe" and submit',
    ]);
  });

  it("every case fills the other required fields validly and ends by clicking submit", () => {
    const tooShort = cases.find((c) => c.category === "min_length")!;
    expect(tooShort.steps.map((s) => [s.action, s.input?.length ?? s.input])).toEqual([
      ["fill", 18], // email: "tester@example.com"
      ["fill", 7], // the field under test
      ["click", undefined],
    ]);
    expect(tooShort.expected).toMatchObject({ type: "validation_error", locator: { by: "label", value: "Password" } });
    for (const c of cases) expect(c.steps.at(-1)).toMatchObject({ action: "click", locator: { by: "role", name: "Sign in" } });
  });

  it("required-empty replaces that field's valid step with an empty fill", () => {
    const c = cases.find((x) => x.description.startsWith('Leave required "Email"'))!;
    expect(c.steps.map((s) => [s.action, s.input])).toEqual([["fill", ""], ["fill", "Passw0rd!123"], ["click", undefined]]);
  });

  it("the valid cases expect no validation error", () => {
    expect(cases[0].expected).toEqual({ type: "validation_error", not: true });
    expect(cases.at(-1)!.expected).toMatchObject({ type: "validation_error", not: true });
  });

  it("every case satisfies the contract and is valid against the form", () => {
    for (const c of cases) {
      expect(testCaseSchema.safeParse(c).success).toBe(true);
      expect(isValid(c, form)).toBe(true);
    }
  });
});

describe("generateRuleBased: edge cases", () => {
  it("a form with no submit button yields nothing and says why", () => {
    const r = generateRuleBased(formOf([email]));
    expect(r.cases).toEqual([]);
    expect(r.skipped[0]).toMatch(/submit/i);
  });

  it("a required field with a pattern cannot be filled, so the form is skipped with the field named", () => {
    const r = generateRuleBased(formOf([field({ label: "Code", name: "code", required: true, pattern: "[A-Z]{3}" }), submit]));
    expect(r.cases).toEqual([]);
    expect(r.skipped[0]).toContain("Code");
  });

  it("a type=number input gets range cases but no 'abc' case; a text box that is numeric by name does", () => {
    const native = generateRuleBased(formOf([field({ type: "number", label: "Qty", name: "q", min: "1" }), submit])).cases;
    expect(native.map((c) => c.category)).toEqual(["valid", "valid", "range"]);
    const inferred = generateRuleBased(formOf([field({ type: "text", label: "Quantity", name: "quantity" }), submit])).cases;
    expect(inferred.map((c) => c.description)).toContain('Enter "abc" in "Quantity" and submit');
  });

  it("date ranges use the day before the minimum and after the maximum", () => {
    const { cases } = generateRuleBased(formOf([field({ type: "date", label: "Start", name: "d", min: "2024-03-01", max: "2024-12-31" }), submit]));
    expect(cases.filter((c) => c.category === "range").map((c) => c.steps[0].input)).toEqual(["2024-02-29", "2025-01-01"]);
  });

  it("an impossible date attribute produces no date cases", () => {
    const { cases } = generateRuleBased(formOf([field({ type: "date", label: "Start", name: "d", min: "2024-02-31" }), submit]));
    expect(cases.filter((c) => c.category === "range")).toEqual([]);
  });

  it("a select with an empty first option gets a required-empty case; one without does not", () => {
    const withEmpty = field({ tag: "select", type: "select", label: "Country", name: "c", required: true, options: [{ value: "", label: "Choose" }, { value: "np", label: "Nepal" }] });
    const without = field({ tag: "select", type: "select", label: "Plan", name: "p", required: true, options: [{ value: "a", label: "A" }] });
    expect(generateRuleBased(formOf([withEmpty, submit])).cases.map((c) => c.category)).toContain("required");
    expect(generateRuleBased(formOf([without, submit])).cases.map((c) => c.category)).not.toContain("required");
    expect(generateRuleBased(formOf([withEmpty, submit])).cases[0].steps[0]).toMatchObject({ action: "select", input: "np" });
  });

  it("a required checkbox is ticked in the baseline and unticked in its required case", () => {
    const { cases } = generateRuleBased(formOf([field({ type: "checkbox", label: "I agree", name: "a", required: true }), submit]));
    expect(cases[0].steps[0].action).toBe("check");
    expect(cases.find((c) => c.category === "required")!.steps[0].action).toBe("uncheck");
  });

  it("a required radio group is satisfied once and gets no required-empty case", () => {
    const radios = [field({ type: "radio", name: "plan", value: "a", required: true }), field({ type: "radio", name: "plan", value: "b", required: true })];
    const { cases } = generateRuleBased(formOf([...radios, submit]));
    expect(cases[0].steps.filter((s) => s.action === "check")).toHaveLength(1);
    expect(cases.map((c) => c.category)).not.toContain("required");
  });

  it("an enormous maxlength is skipped with a note instead of making a huge value", () => {
    const r = generateRuleBased(formOf([field({ label: "Bio", name: "bio", maxlength: 524288 }), submit]));
    expect(r.cases.map((c) => c.category)).not.toContain("max_length");
    expect(r.skipped[0]).toContain("Bio");
  });

  it("email and url get format cases but no length cases", () => {
    const { cases } = generateRuleBased(formOf([field({ type: "email", label: "E", name: "e", minlength: 5, maxlength: 20 }), field({ type: "url", label: "U", name: "u" }), submit]));
    expect(cases.map((c) => c.category)).not.toContain("min_length");
    expect(cases.filter((c) => c.category === "format")).toHaveLength(2);
  });

  it("a field with no locator is skipped with a note and never appears in any case", () => {
    const r = generateRuleBased(formOf([field({ type: "email" }), submit]));
    expect(r.skipped[0]).toMatch(/no usable locator/);
    expect(r.cases).toHaveLength(1); // only the form-level case
  });

  it("caps the number of cases", () => {
    const many = Array.from({ length: 200 }, (_, i) => field({ label: `F${i}`, name: `f${i}`, minlength: 3, maxlength: 9 }));
    const r = generateRuleBased(formOf([...many, submit]));
    expect(r.cases).toHaveLength(500);
    expect(r.skipped.at(-1)).toMatch(/Stopped at 500/);
  });
});

describe("isValid (metric A)", () => {
  const form = formOf([email, submit]);
  const [first] = generateRuleBased(form).cases;

  it("is false when a case points at a field that is not in the form", () => {
    const bad = { ...first, steps: [{ locator: { by: "label" as const, value: "Invented", exact: true as const }, action: "fill" as const, input: "x" }, ...first.steps] };
    expect(isValid(bad, form)).toBe(false);
  });

  it("is false when the expected outcome points at an unknown field", () => {
    expect(isValid({ ...first, expected: { type: "validation_error", locator: { by: "css", value: "#nope" } } }, form)).toBe(false);
  });

  it("locatorKey ignores key order", () => {
    expect(locatorKey({ exact: true, value: "A", by: "label" })).toBe(locatorKey({ by: "label", value: "A", exact: true }));
  });
});
