import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Dev only: forwards /api to the Express server so the browser sees one origin.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:4000" } },
  test: { environment: "jsdom" },
});
