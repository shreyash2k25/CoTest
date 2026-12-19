import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";

export type AuthUser = { id: string; email: string; role: "user" | "admin" };

const COST = env.NODE_ENV === "test" ? 4 : 10;
// Compared against when the email is unknown, so login timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", COST);

export const hashPassword = (password: string) => bcrypt.hash(password, COST);

export async function register(db: Db, email: string, password: string): Promise<AuthUser> {
  const hash = await hashPassword(password);
  try {
    // Role is never taken from input: new accounts are always 'user' (column default).
    const { rows } = await db.query("insert into users (email, password_hash) values ($1, $2) returning id, email, role", [
      email,
      hash,
    ]);
    return rows[0];
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw new HttpError(409, "Email already registered");
    throw err;
  }
}

export async function login(db: Db, email: string, password: string): Promise<AuthUser> {
  const { rows } = await db.query("select id, email, role, password_hash from users where email = $1", [email]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, "Invalid email or password");
  return { id: user.id, email: user.email, role: user.role };
}

export async function findUser(db: Db, id: string): Promise<AuthUser | null> {
  const { rows } = await db.query("select id, email, role from users where id = $1", [id]);
  return rows[0] ?? null;
}

export const signToken = (user: AuthUser) =>
  jwt.sign({}, env.JWT_SECRET, { subject: user.id, expiresIn: "8h", algorithm: "HS256" });

// Returns the user id, or null for any invalid/expired/tampered token.
export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
