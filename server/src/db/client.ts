import pg from "pg";
import { env } from "../config/env.js";

let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env.example)");
  // shortcut: rejectUnauthorized:false accepts the host's cert chain unverified; pin the provider CA before real data.
  pool ??= new pg.Pool({
    connectionString: env.DATABASE_URL,
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
  });
  return pool;
}
