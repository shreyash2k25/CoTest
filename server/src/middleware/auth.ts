import type { RequestHandler } from "express";
import type { Db } from "../db/types.js";
import { HttpError } from "../errors.js";
import { findUser, verifyToken, type AuthUser } from "../modules/auth/service.js";

export const COOKIE_NAME = "cotest_token";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// The role comes from the database on every request, so a deleted or demoted user loses access immediately.
export const requireAuth =
  (db: Db): RequestHandler =>
  async (req, _res, next) => {
    const userId = verifyToken(req.cookies?.[COOKIE_NAME] ?? "");
    const user = userId ? await findUser(db, userId) : null;
    if (!user) throw new HttpError(401, "Not authenticated");
    req.user = user;
    next();
  };

export const requireRole =
  (role: AuthUser["role"]): RequestHandler =>
  (req, _res, next) => {
    if (req.user?.role !== role) throw new HttpError(403, "Forbidden");
    next();
  };
