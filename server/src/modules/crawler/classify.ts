import type { ExtractedField } from "./extract.js";

export type Kind =
  | "text" | "email" | "password" | "number" | "range" | "tel" | "url" | "search"
  | "date" | "time" | "datetime" | "month" | "week" | "color" | "file"
  | "checkbox" | "radio" | "select" | "textarea" | "submit" | "button";

// Descriptors the executor turns into Playwright calls (see locator.ts). CSS is the last resort.
export type Locator =
  | { by: "label"; value: string; exact: true }
  | { by: "placeholder"; value: string; exact: true }
  | { by: "role"; role: "button"; name: string; exact: true }
  | { by: "css"; value: string };

export type Confidence = "high" | "medium" | "low";
export type Classification = { kind: Kind; locator: Locator | null; confidence: Confidence };

const INPUT_TYPE_KINDS: Record<string, Kind> = {
  text: "text", email: "email", password: "password", number: "number", range: "range", tel: "tel", url: "url",
  search: "search", date: "date", time: "time", "datetime-local": "datetime", month: "month", week: "week",
  color: "color", file: "file", checkbox: "checkbox", radio: "radio", submit: "submit", image: "submit",
  button: "button", reset: "button",
};

// Step 1 of the kind chain: the tag / type attribute is authoritative when it says something specific.
function kindFromAttributes(f: ExtractedField): Kind {
  if (f.tag === "select") return "select";
  if (f.tag === "textarea") return "textarea";
  if (f.tag === "button") return f.type === "button" || f.type === "reset" ? "button" : "submit";
  return INPUT_TYPE_KINDS[f.type ?? "text"] ?? "text";
}

// Step 2: a generic text box can still be an email/phone/etc. by what it is called. Whole words only,
// so "update" never counts as "date". Earlier rows win ("phone number" is a phone, not a number).
const KEYWORDS: [Kind, string[]][] = [
  ["email", ["email"]],
  ["password", ["password", "passwd", "pwd", "passcode"]],
  ["tel", ["phone", "mobile", "telephone", "tel", "cell"]],
  ["url", ["url", "website", "homepage"]],
  ["date", ["date", "dob", "birthday", "birthdate"]],
  ["number", ["quantity", "qty", "age", "amount"]],
];

function words(...parts: (string | null)[]): Set<string> {
  const text = parts
    .filter(Boolean)
    .join(" ")
    .replace(/([a-z])([A-Z])/g, "$1 $2") // camelCase -> camel Case
    .replace(/\be[-\s_]?mail\b/gi, "email"); // e-mail, e_mail, eMail
  return new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
}

function kindFromKeywords(f: ExtractedField): Kind | null {
  const hints = words(f.name, f.domId, f.label, f.placeholder);
  return KEYWORDS.find(([, list]) => list.some((w) => hints.has(w)))?.[0] ?? null;
}

const cssAttr = (key: string, value: string) => `[${key}="${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"]`;

type Context = { labelUnique: boolean; placeholderUnique: boolean };

// Locator chain: label -> placeholder -> id -> name. The first three read like a user would find the field;
// CSS on id/name is the precise fallback. Null means the field cannot be targeted reliably.
function chooseLocator(f: ExtractedField, kind: Kind, ctx: Context): Locator | null {
  if (kind === "submit" || kind === "button") {
    if (f.label && ctx.labelUnique) return { by: "role", role: "button", name: f.label, exact: true };
  } else {
    if (f.label && ctx.labelUnique && f.labelExact) return { by: "label", value: f.label, exact: true };
    if (f.placeholder && ctx.placeholderUnique) return { by: "placeholder", value: f.placeholder, exact: true };
  }
  if (f.domId) return { by: "css", value: `${f.tag}${cssAttr("id", f.domId)}` };
  if (f.name) {
    // Radios/checkboxes in a group share a name, so the value tells them apart.
    const value = (kind === "radio" || kind === "checkbox") && f.value != null ? cssAttr("value", f.value) : "";
    return { by: "css", value: `${f.tag}${cssAttr("name", f.name)}${value}` };
  }
  return null;
}

// high: we know the kind from the markup AND can find it by label/placeholder/role.
// medium: only one of those holds. low: neither, or no locator at all (needs human context).
export function classifyField(f: ExtractedField, ctx: Context = { labelUnique: true, placeholderUnique: true }): Classification {
  const attributeKind = kindFromAttributes(f);
  const keywordKind = attributeKind === "text" ? kindFromKeywords(f) : null;
  const kind = keywordKind ?? attributeKind;
  const locator = chooseLocator(f, kind, ctx);

  if (!locator) return { kind, locator, confidence: "low" };
  const score = Number(keywordKind === null) + Number(locator.by !== "css");
  return { kind, locator, confidence: (["low", "medium", "high"] as const)[score] };
}

// Classifies every field of one form. Labels/placeholders that appear twice in the form are not
// usable as locators (they would match two elements), so those fields fall back to id/name.
export function classifyForm(fields: ExtractedField[]): Classification[] {
  const count = (pick: (f: ExtractedField) => string | null) => {
    const counts = new Map<string, number>();
    for (const f of fields) {
      const v = pick(f);
      if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return counts;
  };
  const labels = count((f) => f.label);
  const placeholders = count((f) => f.placeholder);
  return fields.map((f) =>
    classifyField(f, {
      labelUnique: !f.label || labels.get(f.label) === 1,
      placeholderUnique: !f.placeholder || placeholders.get(f.placeholder) === 1,
    }),
  );
}
