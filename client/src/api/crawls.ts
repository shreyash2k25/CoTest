import { api } from "./client";

export type Locator =
  | { by: "label"; value: string; exact: true }
  | { by: "placeholder"; value: string; exact: true }
  | { by: "role"; role: "button"; name: string; exact: true }
  | { by: "css"; value: string };

export type CrawledField = {
  id: string;
  position: number;
  tag: string;
  type: string | null;
  name: string | null;
  domId: string | null;
  label: string | null;
  placeholder: string | null;
  value: string | null;
  required: boolean;
  minLength: number | null;
  maxLength: number | null;
  min: string | null;
  max: string | null;
  pattern: string | null;
  options: { value: string; label: string | null }[] | null;
  kind: string | null;
  locator: Locator | null;
  confidence: "high" | "medium" | "low" | null;
};

export type CrawledForm = {
  id: string;
  pageId: string;
  formIndex: number;
  domId: string | null;
  action: string | null;
  method: string | null;
  fields: CrawledField[];
};

export type CrawledPage = {
  id: string;
  url: string;
  title: string | null;
  depth: number;
  forms: CrawledForm[];
};

export type Crawl = {
  id: string;
  userId: string;
  startUrl: string;
  status: "running" | "done" | "failed";
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  pages: CrawledPage[];
};

export function startCrawl(url: string) {
  return api<{ id: string; status: "running" | "done" | "failed" }>("/crawls", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function getCrawl(id: string) {
  return api<Crawl>(`/crawls/${id}`);
}
