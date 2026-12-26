import { api } from "./client";
import type { Locator } from "./crawls";

export type TestStep = {
  locator: Locator;
  action: "fill" | "select" | "check" | "uncheck" | "click";
  input?: string;
};

export type TestAssertion = {
  type: "validation_error" | "redirect" | "visible" | "hidden" | "enabled" | "disabled";
  locator?: Locator;
  value?: string;
  not?: boolean;
};

export type GenerationRun = {
  id: string;
  method: "rule" | "llm";
  status: "ok" | "failed";
  error: string | null;
  model: string | null;
  durationMs: number | null;
  skipped: string[];
  createdAt: string;
};

export type GeneratedTestCase = {
  id: string;
  runId: string;
  position: number;
  source: "rule" | "llm";
  category: string;
  description: string;
  steps: TestStep[];
  expected: TestAssertion;
  valid: boolean;
  status: "pending" | "accepted_unchanged" | "accepted_edited" | "rejected";
};

export type GenerateResponse = {
  runId: string;
  method: "rule" | "llm";
  status: "ok" | "failed";
  created: number;
  invalid: number;
  skipped: string[];
  error?: string;
  model?: string;
  durationMs?: number;
};

export function generateTests(formId: string, method: "rule" | "llm") {
  return api<GenerateResponse>(`/forms/${formId}/generate`, {
    method: "POST",
    body: JSON.stringify({ method }),
  });
}

export function listFormTests(formId: string) {
  return api<{ runs: GenerationRun[]; cases: GeneratedTestCase[] }>(`/forms/${formId}/tests`);
}
