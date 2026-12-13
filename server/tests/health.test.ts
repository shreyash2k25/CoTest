import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/types.js";

// Health needs no database; the stub fails loudly if anything touches it.
const noDb = {
  query: () => {
    throw new Error("unexpected db call");
  },
} as unknown as Db;

describe("GET /api/health", () => {
  it("returns ok", async () => {
    const res = await request(createApp(noDb)).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});
