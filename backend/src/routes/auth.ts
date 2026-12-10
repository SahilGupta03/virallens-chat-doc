import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db";
import { setAuthCookie, clearAuthCookie, requireAuth } from "../auth";

export const authRouter = Router();

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters"),
});

// POST /auth/signup
authRouter.post("/signup", async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { email, password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
      [email, passwordHash],
    );
    setAuthCookie(res, rows[0].id);
    res.status(201).json({ id: rows[0].id, email });
  } catch (err) {
    // 23505 = Postgres "unique violation" (email already taken)
    if ((err as { code?: string }).code === "23505") {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }
    throw err;
  }
});

// POST /auth/login
authRouter.post("/login", async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { email, password } = parsed.data;

  const { rows } = await pool.query<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE email = $1",
    [email],
  );
  const user = rows[0];
  const ok = user ? await bcrypt.compare(password, user.password_hash) : false;

  if (!user || !ok) {
    res.status(401).json({ error: "Wrong email or password" });
    return;
  }
  setAuthCookie(res, user.id);
  res.json({ id: user.id, email });
});

// POST /auth/logout
authRouter.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// GET /auth/me  -> who is logged in?
authRouter.get("/me", requireAuth, async (req, res) => {
  const { rows } = await pool.query<{ id: string; email: string }>(
    "SELECT id, email FROM users WHERE id = $1",
    [req.userId],
  );
  if (!rows[0]) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  res.json(rows[0]);
});