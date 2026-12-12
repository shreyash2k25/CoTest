import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Vitest does not load .env into process.env by itself; DB tests need DATABASE_URL.
export default defineConfig({ test: { env: loadEnv("test", process.cwd(), "") } });
