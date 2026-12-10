import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "./config";

// Tell TypeScript that requests can carry the logged-in user's id
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

const COOKIE_NAME = "token";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.FRONTEND_URL.startsWith("https://"),
};

// Called after a successful signup/login
export function setAuthCookie(res: Response, userId: string): void {
  const token = jwt.sign({ sub: userId }, config.JWT_SECRET, { expiresIn: "7d" });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SEVEN_DAYS_MS });
}

// Called on logout
export function clearAuthCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// Middleware: blocks the request unless a valid token is present
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof payload === "string" || !payload.sub) throw new Error("bad token");
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "Session expired, please log in again" });
  }
}