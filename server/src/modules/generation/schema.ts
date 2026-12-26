import { z } from "zod";

export const generateSchema = z.object({ method: z.enum(["rule", "llm"]) });
