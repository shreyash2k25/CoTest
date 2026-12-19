import { Router, type RequestHandler, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
import type { Db } from "../../db/types.js";
import { HttpError } from "../../errors.js";
import { COOKIE_NAME, requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { loginSchema, registerSchema } from "./schema.js";
import { login, register, signToken, type AuthUser } from "./service.js";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  maxAge: 8 * 60 * 60 * 1000,
};

const startSession = (res: Response, user: AuthUser) => res.cookie(COOKIE_NAME, signToken(user), cookieOptions);

export function createAuthRouter(db: Db, allowRegistration: boolean) {
  const router = Router();
  // Brute-force guard on credential endpoints. shortcut: per-IP, in-memory; fine for a single instance.
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.NODE_ENV === "test" ? 1000 : 20,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Checked before validation so a closed endpoint reveals nothing about its input rules.
  const registrationGate: RequestHandler = (_req, _res, next) => {
    if (!allowRegistration) throw new HttpError(403, "Registration is disabled");
    next();
  };

  router.post("/register", registrationGate, limiter, validate(registerSchema), async (req, res) => {
    const user = await register(db, req.body.email, req.body.password);
    startSession(res, user).status(201).json(user);
  });

  router.post("/login", limiter, validate(loginSchema), async (req, res) => {
    const user = await login(db, req.body.email, req.body.password);
    startSession(res, user).json(user);
  });

  router.post("/logout", (_req, res) => {
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: undefined }).status(204).end();
  });

  router.get("/me", requireAuth(db), (req, res) => {
    res.json(req.user);
  });

  return router;
}
