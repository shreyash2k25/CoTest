import { z } from "zod";
import type { LlmProvider } from "../../../providers/llm.js";
import { testCaseSchema, type TestCase } from "../../../schemas/testCase.js";
import type { StoredForm } from "../../crawler/service.js";
import { buildFormPrompt } from "./prompt.js";

const llmCaseSchema = testCaseSchema.extend({
  source: z.literal("llm").default("llm"),
});

const llmPayloadSchema = z.object({
  reasoning: z.string().optional(),
  cases: z.array(llmCaseSchema),
});

export type LlmGenerationResult =
  | { ok: true; cases: TestCase[]; skipped: string[]; model: string; durationMs: number }
  | { ok: false; error: string; model: string; durationMs: number };

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

export async function generateLlmBased(form: StoredForm, provider: LlmProvider): Promise<LlmGenerationResult> {
  const started = Date.now();
  let model = provider.model;

  try {
    const prompt = buildFormPrompt(form);
    const completion = await provider.complete(prompt);
    model = completion.model;

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(stripCodeFences(completion.text));
    } catch (err) {
      return {
        ok: false,
        error: `Invalid JSON from LLM: ${err instanceof Error ? err.message : String(err)}`,
        model,
        durationMs: Date.now() - started,
      };
    }

    const validated = llmPayloadSchema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        ok: false,
        error: `LLM output failed schema validation: ${z.prettifyError(validated.error)}`,
        model,
        durationMs: Date.now() - started,
      };
    }

    const cases: TestCase[] = validated.data.cases.map((c) => ({ ...c, source: "llm" }));
    return {
      ok: true,
      cases,
      skipped: [],
      model,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      model,
      durationMs: Date.now() - started,
    };
  }
}
