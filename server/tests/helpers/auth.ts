import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import request from "supertest";
import type { createApp } from "../../src/app.js";

// Inserts a user directly (registration is off by default) and returns a logged-in agent plus the user id.
export async function loginAs(app: ReturnType<typeof createApp>, db: PoolClient, email: string, role: "user" | "admin" = "user") {
  await db.query("insert into users (email, password_hash, role) values ($1, $2, $3)", [email, await bcrypt.hash("password123", 4), role]);
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password: "password123" }).expect(200);
  return { agent, userId: res.body.id as string };
}
