import bcrypt from "bcryptjs";
import { z } from "zod";
import { getPool } from "../../db/client.js";

// Creates the admin account, or resets its password if it already exists. Run: npm run seed:admin
const { ADMIN_EMAIL, ADMIN_PASSWORD } = z
  .object({ ADMIN_EMAIL: z.email(), ADMIN_PASSWORD: z.string().min(8) })
  .parse(process.env);

const pool = getPool();
try {
  await pool.query(
    `insert into users (email, password_hash, role) values ($1, $2, 'admin')
     on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin'`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)],
  );
  console.log(`admin ready: ${ADMIN_EMAIL.toLowerCase()}`);
} finally {
  await pool.end();
}
