import { z } from "zod";
import { assertionSchema, CATEGORIES, stepSchema } from "../../schemas/testCase.js";

export const REVIEW_STATUSES = ["pending", "accepted_unchanged", "accepted_edited", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const reviewListQuerySchema = z.object({
  status: z.enum(REVIEW_STATUSES).optional(),
});

const editedFieldsSchema = z.object({
  category: z.enum(CATEGORIES),
  description: z.string().min(1).max(500),
  steps: z.array(stepSchema).min(1).max(250),
  expected: assertionSchema,
});

export const reviewDecisionSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("accept"),
    reviewMs: z.number().int().min(0).max(86_400_000),
  }),
  z.object({
    decision: z.literal("reject"),
    reviewMs: z.number().int().min(0).max(86_400_000),
  }),
  z.object({
    decision: z.literal("edit"),
    reviewMs: z.number().int().min(0).max(86_400_000),
    ...editedFieldsSchema.shape,
  }),
]);

export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;
