import { getPool } from "../../db/client.js";
import { registerSchema } from "./schema.js";
import { hashPassword } from "./service.js";
import { z } from "zod";

// Usage: npm run create-user -- <email> <password> [user|admin]
// Creates the account, or resets its password and role if the email already exists.
const [email, password, role = "user"] = process.argv.slice(2);
const parsed = registerSchema.extend({ role: z.enum(["user", "admin"]) }).safeParse({ email, password, role });
if (!parsed.success) {
  console.error("Usage: npm run create-user -- <email> <password> [user|admin]");
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

const pool = getPool();
try {
  await pool.query(
    `insert into users (email, password_hash, role) values ($1, $2, $3)
     on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role`,
    [parsed.data.email, await hashPassword(parsed.data.password), parsed.data.role],
  );
  console.log(`${parsed.data.role} ready: ${parsed.data.email}`);
} finally {
  await pool.end();
}
