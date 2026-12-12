import { getPool } from "./client.js";
import { migrate } from "./migrate.js";

const pool = getPool();
const db = await pool.connect();
try {
  const applied = await migrate(db);
  console.log(applied.length ? `applied: ${applied.join(", ")}` : "nothing to apply");
} finally {
  db.release();
  await pool.end();
}
