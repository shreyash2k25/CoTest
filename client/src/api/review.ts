import { api } from "./client";
import type { TestAssertion, TestStep } from "./tests";

export type ReviewStatus = "pending" | "accepted_unchanged" | "accepted_edited" | "rejected";

export type ReviewQueueItem = {
  id: string;
  runId: string;
  formId: string;
  formDomId: string | null;
  pageUrl: string;
  position: number;
  source: "rule" | "llm";
  category: string;
  description: string;
  steps: TestStep[];
  expected: TestAssertion;
  valid: boolean;
  status: ReviewStatus;
  reviewedAt: string | null;
  reviewMs: number | null;
  model: string | null;
  createdAt: string;
};

export type ReviewDecisionPayload =
  | { decision: "accept" | "reject"; reviewMs: number }
  | {
      decision: "edit";
      reviewMs: number;
      category: string;
      description: string;
      steps: TestStep[];
      expected: TestAssertion;
    };

export type ReviewDecisionResponse = {
  id: string;
  status: ReviewStatus;
  valid: boolean;
  category: string;
  description: string;
  steps: TestStep[];
  expected: TestAssertion;
  reviewedAt: string;
  reviewMs: number;
};

export function listReviewQueue(status?: ReviewStatus) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return api<{ cases: ReviewQueueItem[] }>(`/review${qs}`);
}

export function submitReviewDecision(testCaseId: string, payload: ReviewDecisionPayload) {
  return api<ReviewDecisionResponse>(`/review/${testCaseId}/decision`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
