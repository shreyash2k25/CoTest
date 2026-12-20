import { describe, expect, it } from "vitest";
import { classifyField, classifyForm } from "../src/modules/crawler/classify.js";
import type { ExtractedField } from "../src/modules/crawler/extract.js";

const field = (over: Partial<ExtractedField>): ExtractedField => ({
  tag: "input", type: "text", name: null, domId: null, label: null, labelExact: true, placeholder: null, value: null,
  required: false, minlength: null, maxlength: null, min: null, max: null, pattern: null, options: null,
  ...over,
});

describe("classifyField: kind", () => {
  it.each([
    [{ type: "email" }, "email"],
    [{ type: "password" }, "password"],
    [{ type: "number" }, "number"],
    [{ type: "tel" }, "tel"],
    [{ type: "datetime-local" }, "datetime"],
    [{ type: "checkbox" }, "checkbox"],
    [{ type: "radio" }, "radio"],
    [{ type: "file" }, "file"],
    [{ type: "submit" }, "submit"],
    [{ type: "image" }, "submit"],
    [{ type: "reset" }, "button"],
    [{ type: "something-new" }, "text"],
    [{ type: null }, "text"],
    [{ tag: "select", type: "select" }, "select"],
    [{ tag: "textarea", type: "textarea" }, "textarea"],
    [{ tag: "button", type: "submit" }, "submit"],
    [{ tag: "button", type: "button" }, "button"],
  ] as [Partial<ExtractedField>, string][])("%o -> %s", (over, kind) => {
    expect(classifyField(field(over)).kind).toBe(kind);
  });

  it.each([
    [{ name: "user_email" }, "email"],
    [{ name: "e-mail" }, "email"],
    [{ domId: "contactEmail" }, "email"],
    [{ name: "confirm_password" }, "password"],
    [{ label: "Mobile" }, "tel"],
    [{ label: "Phone number" }, "tel"], // phone wins over number
    [{ name: "website" }, "url"],
    [{ label: "Date of birth" }, "date"],
    [{ name: "qty" }, "number"],
    [{ name: "update" }, "text"], // whole words only: not "date"
    [{ name: "message" }, "text"], // not "age"
    [{ name: "username" }, "text"],
    [{}, "text"],
  ] as [Partial<ExtractedField>, string][])("generic text %o -> %s by keyword", (over, kind) => {
    expect(classifyField(field(over)).kind).toBe(kind);
  });

  it("an explicit type is never overridden by a keyword", () => {
    expect(classifyField(field({ type: "number", name: "email" })).kind).toBe("number");
  });
});

describe("classifyField: locator and confidence", () => {
  it("label -> high", () => {
    expect(classifyField(field({ type: "email", label: "Email", name: "e" }))).toEqual({
      kind: "email",
      locator: { by: "label", value: "Email", exact: true },
      confidence: "high",
    });
  });

  it("a label that is not an exact match (wrapped select) is skipped in favour of id/name", () => {
    const r = classifyField(field({ tag: "select", type: "select", label: "Country", labelExact: false, name: "country" }));
    expect(r.locator).toEqual({ by: "css", value: 'select[name="country"]' });
    expect(r.confidence).toBe("medium");
  });

  it("placeholder is used when there is no label", () => {
    const r = classifyField(field({ type: "password", placeholder: "Secret", name: "pw" }));
    expect(r.locator).toEqual({ by: "placeholder", value: "Secret", exact: true });
    expect(r.confidence).toBe("high");
  });

  it("id beats name for the CSS fallback; name-only works", () => {
    expect(classifyField(field({ domId: "q", name: "x" })).locator).toEqual({ by: "css", value: 'input[id="q"]' });
    expect(classifyField(field({ name: "x" })).locator).toEqual({ by: "css", value: 'input[name="x"]' });
  });

  it("CSS fallback escapes quotes", () => {
    expect(classifyField(field({ name: 'a"b' })).locator).toEqual({ by: "css", value: 'input[name="a\\"b"]' });
  });

  it("radios in a group are told apart by value", () => {
    expect(classifyField(field({ type: "radio", name: "plan", value: "pro" })).locator).toEqual({
      by: "css",
      value: 'input[name="plan"][value="pro"]',
    });
  });

  it("buttons are found by role and accessible name", () => {
    expect(classifyField(field({ tag: "button", type: "submit", label: "Sign in" }))).toEqual({
      kind: "submit",
      locator: { by: "role", role: "button", name: "Sign in", exact: true },
      confidence: "high",
    });
  });

  it("confidence: plain text + label is high; keyword kind + label is medium; explicit kind + css is medium; keyword + css is low", () => {
    expect(classifyField(field({ name: "mail", label: "Contact", domId: "c" })).confidence).toBe("high"); // 'mail' alone is no keyword: plain text, found by label
    expect(classifyField(field({ label: "Phone" })).confidence).toBe("medium");
    expect(classifyField(field({ type: "email", name: "x" })).confidence).toBe("medium");
    expect(classifyField(field({ name: "user_email" })).confidence).toBe("low");
  });

  it("a field with no label, placeholder, id or name has no locator and is low", () => {
    expect(classifyField(field({ type: "email" }))).toEqual({ kind: "email", locator: null, confidence: "low" });
  });
});

describe("classifyForm", () => {
  it("does not use a label that appears twice in the form; falls back to id/name", () => {
    const [a, b, c] = classifyForm([
      field({ label: "Address", domId: "a1" }),
      field({ label: "Address", domId: "a2" }),
      field({ label: "City", domId: "c" }),
    ]);
    expect(a.locator).toEqual({ by: "css", value: 'input[id="a1"]' });
    expect(b.locator).toEqual({ by: "css", value: 'input[id="a2"]' });
    expect(c.locator).toEqual({ by: "label", value: "City", exact: true });
  });

  it("duplicate labels with nothing else to go on leave the field untargetable", () => {
    const [a] = classifyForm([field({ label: "Name" }), field({ label: "Name" })]);
    expect(a).toMatchObject({ locator: null, confidence: "low" });
  });

  it("returns one classification per field, in order", () => {
    expect(classifyForm([field({ type: "email" }), field({ type: "password" })]).map((c) => c.kind)).toEqual(["email", "password"]);
  });
});
