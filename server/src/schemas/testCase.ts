import { z } from "zod";

// How the executor finds an element. Produced by the crawler's classifier, resolved by crawler/locator.ts.
export const locatorSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal("label"), value: z.string().min(1), exact: z.literal(true) }),
  z.object({ by: z.literal("placeholder"), value: z.string().min(1), exact: z.literal(true) }),
  z.object({ by: z.literal("role"), role: z.literal("button"), name: z.string().min(1), exact: z.literal(true) }),
  z.object({ by: z.literal("css"), value: z.string().min(1) }),
]);

export const stepSchema = z
  .object({
    locator: locatorSchema,
    action: z.enum(["fill", "select", "check", "uncheck", "click"]),
    input: z.string().max(10_000).optional(), // required for fill and select; "" clears a field
  })
  .refine((s) => (s.action === "fill" || s.action === "select" ? s.input !== undefined : true), "fill and select need an input");

// What must be true after the steps ran. `not: true` inverts it ("no validation error appeared").
export const assertionSchema = z.object({
  type: z.enum(["validation_error", "redirect", "visible", "hidden", "enabled", "disabled"]),
  locator: locatorSchema.optional(),
  value: z.string().max(2000).optional(),
  not: z.boolean().optional(),
});

export const CATEGORIES = ["valid", "required", "min_length", "max_length", "format", "range", "other"] as const;

// One test case = the steps to run on one form (ending with the submit click) plus one expected outcome.
export const testCaseSchema = z.object({
  source: z.enum(["rule", "llm"]),
  category: z.enum(CATEGORIES),
  description: z.string().min(1).max(500),
  steps: z.array(stepSchema).min(1).max(250),
  expected: assertionSchema,
});

export type Locator = z.infer<typeof locatorSchema>;
export type Step = z.infer<typeof stepSchema>;
export type Assertion = z.infer<typeof assertionSchema>;
export type TestCase = z.infer<typeof testCaseSchema>;
