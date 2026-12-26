import { z } from "zod";

// "llm" joins this list in T10.
export const generateSchema = z.object({ method: z.enum(["rule"]) });
