export interface LlmResponse {
  text: string;
  model: string;
}

export interface LlmProvider {
  readonly model: string;
  complete(prompt: string): Promise<LlmResponse>;
}

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";

type GroqChatResponse = {
  model?: string;
  choices?: Array<{ message?: { content?: string | null } }>;
  error?: { message?: string };
};

export function createGroqProvider(apiKey: string, model = DEFAULT_GROQ_MODEL): LlmProvider {
  return {
    model,
    async complete(prompt: string): Promise<LlmResponse> {
      const res = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_completion_tokens: 4096,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are a senior QA engineer generating Playwright functional test cases for HTML forms. Always reply with a single valid JSON object matching the requested schema.",
            },
            { role: "user", content: prompt },
          ],
        }),
      });

      const body = (await res.json().catch(() => ({}))) as GroqChatResponse;
      if (!res.ok) {
        const message = body.error?.message || `Groq API request failed with HTTP ${res.status}`;
        throw new Error(message);
      }

      const text = body.choices?.[0]?.message?.content;
      if (typeof text !== "string" || text.trim().length === 0) {
        throw new Error("Groq API returned an empty completion");
      }

      return { text, model: body.model ?? model };
    },
  };
}
