# ADR-001: LLM Test Generation Provider and Prompt

## Status
Accepted (T10)

## Decision
- **Provider:** Groq (`https://api.groq.com/openai/v1/chat/completions`), called with Node's built-in `fetch` and authenticated via `GROQ_API_KEY`.
- **Default model:** `openai/gpt-oss-120b` (overridable via `GROQ_MODEL`). `llama-3.3-70b-versatile` was initially attempted but is not available on the active Groq account.
- **Interface:** `LlmProvider` (`server/src/providers/llm.ts`) so tests inject a fake provider without network access or an API key.
- **Prompting strategy:** One fixed chain-of-thought prompt (`server/src/modules/generation/llm/prompt.ts`), one call per form. No prompt-strategy comparison is performed.
- **Output format:** JSON object mode (`response_format: { type: "json_object" }`, `temperature: 0.2`) containing:
  - `reasoning`: step-by-step analysis of the form's purpose, field constraints, and exact locators.
  - `cases`: array validated against `testCaseSchema` (`server/src/schemas/testCase.ts`).

## Failure & Validity Handling
- **Missing `GROQ_API_KEY`:** returns HTTP `503` for `method: "llm"`; rule-based generation is unaffected.
- **Bad JSON / schema mismatch / provider error:** stores zero rows in `test_cases` and inserts a `generation_runs` row with `status = 'failed'`, `error`, `model`, and `duration_ms`.
- **Hallucinated/invented locators:** stored in `test_cases` with `valid = false` via the shared `isValid(testCase, form)` helper (metric A).

## Prompt Summary
The fixed prompt instructs the model to:
1. Identify the form's purpose and submit button.
2. Review each field's type, constraints (`required`, `minlength`, `maxlength`, `min`, `max`, `pattern`, `options`), and exact `locator`.
3. Plan valid submission, missing required fields, format/range/length boundaries, and edge cases.
4. Copy exact `locator` objects from the provided form JSON without inventing selectors.

## Live Verification (Manual)
- **Model:** `openai/gpt-oss-120b`
- **Duration:** `2294 ms`
- **Input:** Sample login form (`Email` required email, `Password` required minLength 8 / maxLength 64, `Remember me` checkbox, `Sign in` submit button).
- **Result:** `7` schema-valid cases returned, `0` invalid locators (`7/7` passed `isValid()`):
  - `valid`: login with Remember me checked / unchecked
  - `required`: missing Email / missing Password
  - `min_length`: description said 7 characters, actual input `"Short7"` was 6 characters (a real LLM quirk demonstrating why human review matters)
  - `max_length`: 65 characters (`"a".repeat(65)`)
  - `format`: `"invalidemail.com"` (missing `@`)
