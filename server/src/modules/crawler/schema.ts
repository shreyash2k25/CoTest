import { z } from "zod";

// Format only; the SSRF check (protocol, credentials, address) happens in assertPublicUrl.
export const createCrawlSchema = z.object({
  url: z.string().trim().max(2048).pipe(z.url()),
});
