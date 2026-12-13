import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Vitest does not load .env into process.env by itself; DB tests need DATABASE_URL.
// The JWT_SECRET default is test-only and is overridden by a real .env or CI value.
export default defineConfig({
  test: {
    env: { JWT_SECRET: "test-only-secret-test-only-secret-1234", ...loadEnv("test", process.cwd(), "") },
  },
});
