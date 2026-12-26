import { chromium, type Page } from "playwright";
import { env } from "../../config/env.js";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import type { AuthUser } from "../auth/service.js";
import type { Locator } from "../../schemas/testCase.js";
import { classifyForm, type Classification, type Confidence, type Kind } from "./classify.js";
import { EXTRACT_FORMS_SCRIPT, type ExtractedField, type ExtractedForm } from "./extract.js";
import { assertPublicUrl, defaultResolver, type Resolver } from "./ssrf.js";

export type CrawlOptions = { allowPrivate: boolean };

// Caps so one hostile or huge page cannot flood the database.
const MAX_FORMS_PER_PAGE = 100;
const MAX_FIELDS_PER_FORM = 200;
const NAV_TIMEOUT_MS = 20_000;

// Postgres text cannot hold NUL bytes; also bound string sizes.
const clean = (s: string | null | undefined, max = 500) => (s == null ? null : s.replaceAll("\u0000", "").slice(0, max));

export async function startCrawl(db: Db, userId: string, rawUrl: string, options: CrawlOptions) {
  const url = await assertPublicUrl(rawUrl, options);
  const running = await db.query("select 1 from crawls where user_id = $1 and status = 'running' limit 1", [userId]);
  if (running.rows.length > 0) throw new HttpError(409, "A crawl is already running");

  const { rows } = await db.query("insert into crawls (user_id, start_url) values ($1, $2) returning id, status", [
    userId,
    url.href,
  ]);
  // Runs in the background: the request returns now and the client polls GET /api/crawls/:id.
  // shortcut: in-process, no job queue. A restart abandons running crawls (see failStaleCrawls).
  runCrawl(db, rows[0].id, url.href, options).catch((err) => console.error("crawl bookkeeping failed", err));
  return rows[0] as { id: string; status: string };
}

// A crawl cannot survive a server restart, so mark leftovers as failed instead of "running" forever.
export async function failStaleCrawls(db: Db) {
  await db.query("update crawls set status = 'failed', error = 'Server restarted', finished_at = now() where status = 'running'");
}

async function runCrawl(db: Db, crawlId: string, startUrl: string, options: CrawlOptions) {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: env.CHROMIUM_EXECUTABLE_PATH });
    const page = await (await browser.newContext()).newPage();
    await guardRequests(page, options);
    await page.goto(startUrl, { timeout: NAV_TIMEOUT_MS, waitUntil: "load" });
    // Best effort for pages that build their forms after load; timer-based rendering can still be missed.
    await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    await savePage(db, crawlId, page, 0);
    await finish(db, crawlId, "done");
  } catch (err) {
    await finish(db, crawlId, "failed", String((err as Error).message).split("\n")[0].slice(0, 300));
  } finally {
    await browser?.close().catch(() => {});
  }
}

// The SSRF check on the start URL is not enough: redirects and page requests are re-checked here,
// and images/media/fonts are dropped since the crawler only needs the DOM.
// shortcut: the browser resolves DNS again after this check (DNS rebinding is not covered).
async function guardRequests(page: Page, options: CrawlOptions) {
  const cache = new Map<string, Promise<string[]>>();
  const resolve: Resolver = (host) => {
    if (!cache.has(host)) cache.set(host, defaultResolver(host));
    return cache.get(host)!;
  };
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (["image", "media", "font"].includes(request.resourceType())) return route.abort();
    try {
      await assertPublicUrl(request.url(), { allowPrivate: options.allowPrivate, resolve });
    } catch {
      return route.abort();
    }
    return route.continue();
  });
}

async function savePage(db: Db, crawlId: string, page: Page, depth: number) {
  const forms = (await page.evaluate(EXTRACT_FORMS_SCRIPT)) as ExtractedForm[];
  const title = await page.title();
  const pageRow = await db.query("insert into pages (crawl_id, url, title, depth) values ($1, $2, $3, $4) returning id", [
    crawlId,
    clean(page.url(), 2048),
    clean(title),
    depth,
  ]);
  for (const form of forms.slice(0, MAX_FORMS_PER_PAGE)) {
    const formRow = await db.query(
      "insert into forms (page_id, form_index, dom_id, action, method) values ($1, $2, $3, $4, $5) returning id",
      [pageRow.rows[0].id, form.formIndex, clean(form.domId), clean(form.action, 2048), clean(form.method, 10) ?? "get"],
    );
    await insertFields(db, formRow.rows[0].id, form.fields.slice(0, MAX_FIELDS_PER_FORM));
  }
}

const FIELD_COLUMNS = [
  "form_id", "position", "tag", "type", "name", "dom_id", "label", "placeholder",
  "value", "required", "minlength", "maxlength", "min", "max", "pattern", "options",
  "kind", "locator", "confidence",
];

// One multi-row INSERT per form: fewer round trips to a remote database.
async function insertFields(db: Db, formId: string, fields: ExtractedField[]) {
  if (fields.length === 0) return;
  const classes: Classification[] = classifyForm(fields);
  const params: unknown[] = [];
  const tuples = fields.map((f, i) => {
    params.push(
      formId, i, f.tag, clean(f.type, 50), clean(f.name), clean(f.domId), clean(f.label), clean(f.placeholder),
      clean(f.value), f.required, f.minlength, f.maxlength, clean(f.min, 50), clean(f.max, 50), clean(f.pattern),
      f.options ? JSON.stringify(f.options.slice(0, 200).map((o) => ({ value: clean(o.value), label: clean(o.label) }))) : null,
      classes[i].kind, classes[i].locator ? JSON.stringify(classes[i].locator) : null, classes[i].confidence,
    );
    return `(${FIELD_COLUMNS.map((_, j) => `$${i * FIELD_COLUMNS.length + j + 1}`).join(", ")})`;
  });
  await db.query(`insert into fields (${FIELD_COLUMNS.join(", ")}) values ${tuples.join(", ")}`, params);
}

async function finish(db: Db, crawlId: string, status: "done" | "failed", error: string | null = null) {
  await db.query("update crawls set status = $2, error = $3, finished_at = now() where id = $1", [crawlId, status, error]);
}

// Crawl with its pages, forms and fields nested. Owners see their own crawls; admins see all.
export async function getCrawl(db: Db, id: string, user: AuthUser) {
  const { rows } = await db.query(
    `select id, user_id as "userId", start_url as "startUrl", status, error,
            created_at as "createdAt", finished_at as "finishedAt" from crawls where id = $1`,
    [id],
  );
  const crawl = rows[0];
  if (!crawl || (crawl.userId !== user.id && user.role !== "admin")) throw new HttpError(404, "Crawl not found");

  const pages = (await db.query("select id, url, title, depth from pages where crawl_id = $1 order by created_at, id", [id])).rows;
  const forms = pages.length
    ? (
        await db.query(
          `select id, page_id as "pageId", form_index as "formIndex", dom_id as "domId", action, method
           from forms where page_id = any($1::uuid[]) order by form_index`,
          [pages.map((p) => p.id)],
        )
      ).rows
    : [];
  const fields = forms.length
    ? (
        await db.query(
          `select id, form_id as "formId", position, tag, type, name, dom_id as "domId", label, placeholder, value,
                  required, minlength as "minLength", maxlength as "maxLength", min, max, pattern, options,
                  kind, locator, confidence
           from fields where form_id = any($1::uuid[]) order by position`,
          [forms.map((f) => f.id)],
        )
      ).rows
    : [];

  return {
    ...crawl,
    pages: pages.map((p) => ({
      ...p,
      forms: forms.filter((f) => f.pageId === p.id).map((f) => ({ ...f, fields: fields.filter((x) => x.formId === f.id) })),
    })),
  };
}

export type StoredField = {
  id: string;
  position: number;
  tag: string;
  type: string | null;
  name: string | null;
  label: string | null;
  value: string | null;
  required: boolean;
  minLength: number | null;
  maxLength: number | null;
  min: string | null;
  max: string | null;
  pattern: string | null;
  options: { value: string; label: string | null }[] | null;
  // Null for forms crawled before field classification existed: re-crawl them.
  kind: Kind | null;
  locator: Locator | null;
  confidence: Confidence | null;
};

export type StoredForm = { id: string; domId: string | null; pageId: string; fields: StoredField[] };

// One form with its fields, if the user owns the crawl it came from (admins can read any).
export async function getForm(db: Db, formId: string, user: AuthUser): Promise<StoredForm> {
  const { rows } = await db.query(
    `select f.id, f.dom_id as "domId", f.page_id as "pageId", c.user_id as "ownerId"
     from forms f join pages p on p.id = f.page_id join crawls c on c.id = p.crawl_id where f.id = $1`,
    [formId],
  );
  const form = rows[0];
  if (!form || (form.ownerId !== user.id && user.role !== "admin")) throw new HttpError(404, "Form not found");
  const fields = (
    await db.query(
      `select id, position, tag, type, name, label, value, required, minlength as "minLength", maxlength as "maxLength",
              min, max, pattern, options, kind, locator, confidence
       from fields where form_id = $1 order by position`,
      [formId],
    )
  ).rows;
  return { id: form.id, domId: form.domId, pageId: form.pageId, fields };
}
