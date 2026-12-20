// Runs inside the page. Kept as a plain string (not a function) because tsx/esbuild rewrites
// named functions with helpers that do not exist in the browser, which breaks page.evaluate.
export const EXTRACT_FORMS_SCRIPT = `(() => {
  const text = (s) => (s || "").replace(/\\s+/g, " ").trim() || null;
  const int = (v) => {
    const n = Number(v);
    return v !== null && v !== "" && Number.isInteger(n) && n >= 0 && n <= 2147483647 ? n : null;
  };
  // A label can wrap its control (<label>Country <select>...</select></label>). We keep only the label's own
  // words, and report exact=false when the control added text (options), because getByLabel(exact) then no longer matches.
  const labelOf = (el) => {
    const l = el.labels && el.labels[0];
    if (!l) return { text: null, exact: true };
    const copy = l.cloneNode(true);
    copy.querySelectorAll("input, select, textarea, button").forEach((n) => n.remove());
    const cleaned = text(copy.textContent);
    return { text: cleaned, exact: cleaned === text(l.textContent) };
  };
  return Array.from(document.querySelectorAll("form")).map((form, formIndex) => ({
    formIndex,
    domId: form.id || null,
    action: form.action || null,
    method: (form.method || "get").toLowerCase(),
    fields: Array.from(form.querySelectorAll("input, select, textarea, button"))
      .filter((el) => !(el.tagName === "INPUT" && el.type === "hidden"))
      .map((el) => {
        const tag = el.tagName.toLowerCase();
        const type = tag === "select" ? "select" : tag === "textarea" ? "textarea" : el.type || null;
        const isButton = tag === "button" || (tag === "input" && ["submit", "button", "reset", "image"].includes(el.type));
        const own = labelOf(el);
        const label =
          own.text ||
          text(el.getAttribute("aria-label")) ||
          (isButton ? text(tag === "button" ? el.textContent : el.value) : null);
        return {
          tag,
          type,
          name: el.getAttribute("name"),
          domId: el.id || null,
          label,
          labelExact: own.text ? own.exact : true,
          placeholder: el.getAttribute("placeholder"),
          value: el.getAttribute("value"),
          required: Boolean(el.required),
          minlength: int(el.getAttribute("minlength")),
          maxlength: int(el.getAttribute("maxlength")),
          min: el.getAttribute("min"),
          max: el.getAttribute("max"),
          pattern: el.getAttribute("pattern"),
          options: tag === "select" ? Array.from(el.options).map((o) => ({ value: o.value, label: text(o.textContent) })) : null,
        };
      }),
  }));
})()`;

export type ExtractedField = {
  tag: string;
  type: string | null;
  name: string | null;
  domId: string | null;
  label: string | null;
  // False when the label wraps a control whose own text (e.g. <option>s) is part of the label's text.
  labelExact: boolean;
  placeholder: string | null;
  value: string | null;
  required: boolean;
  minlength: number | null;
  maxlength: number | null;
  min: string | null;
  max: string | null;
  pattern: string | null;
  options: { value: string; label: string | null }[] | null;
};

export type ExtractedForm = {
  formIndex: number;
  domId: string | null;
  action: string | null;
  method: string;
  fields: ExtractedField[];
};
