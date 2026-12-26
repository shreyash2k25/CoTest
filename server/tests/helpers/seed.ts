import type { PoolClient } from "pg";
import { classifyForm } from "../../src/modules/crawler/classify.js";
import type { ExtractedField } from "../../src/modules/crawler/extract.js";

export const field = (over: Partial<ExtractedField>): ExtractedField => ({
  tag: "input", type: "text", name: null, domId: null, label: null, labelExact: true, placeholder: null, value: null,
  required: false, minlength: null, maxlength: null, min: null, max: null, pattern: null, options: null,
  ...over,
});

// Inserts a finished crawl with one form straight into the database (no browser), classified like a real crawl.
export async function seedForm(db: PoolClient, userId: string, fields: ExtractedField[]): Promise<string> {
  const crawl = await db.query("insert into crawls (user_id, start_url, status) values ($1, 'https://example.com/', 'done') returning id", [userId]);
  const page = await db.query("insert into pages (crawl_id, url, title, depth) values ($1, 'https://example.com/', 'Seed', 0) returning id", [crawl.rows[0].id]);
  const form = await db.query("insert into forms (page_id, form_index, dom_id, method) values ($1, 0, 'seed', 'post') returning id", [page.rows[0].id]);
  const classes = classifyForm(fields);
  for (const [i, f] of fields.entries()) {
    await db.query(
      `insert into fields (form_id, position, tag, type, name, dom_id, label, placeholder, value, required, minlength, maxlength,
                           min, max, pattern, options, kind, locator, confidence)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [
        form.rows[0].id, i, f.tag, f.type, f.name, f.domId, f.label, f.placeholder, f.value, f.required, f.minlength, f.maxlength,
        f.min, f.max, f.pattern, f.options ? JSON.stringify(f.options) : null,
        classes[i].kind, classes[i].locator ? JSON.stringify(classes[i].locator) : null, classes[i].confidence,
      ],
    );
  }
  return form.rows[0].id;
}
