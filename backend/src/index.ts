import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import multer from "multer";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { config } from "./config";
import { pool } from "./db";
import { authRouter } from "./routes/auth";
import { documentsRouter } from "./routes/documents";
import { chatRouter } from "./routes/chat";
import { openApiSpec } from "./openapi";
import { failInterruptedUploads } from "./ingest";
import { warmUpEmbeddings } from "./embeddings";

const app = express();

app.use(cors({ origin: config.FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Slow down password guessing and runaway LLM costs (per IP)
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, message: { error: "Too many attempts, try again later" } });
const chatLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20, message: { error: "Too many questions, slow down a little" } });

// Is the API up, and can it reach the database?
app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
});

app.use("/auth/login", authLimiter);
app.use("/auth/signup", authLimiter);
app.use("/auth", authRouter);
app.use("/documents", documentsRouter);
app.use("/chat", chatLimiter, chatRouter);

// Interactive API docs
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
app.get("/openapi.json", (_req, res) => {
  res.json(openApiSpec);
});

// Last line of defence: any error thrown in a route ends up here
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    res.status(tooBig ? 413 : 400).json({
      error: tooBig ? `File is too large (max ${config.MAX_UPLOAD_MB} MB)` : 'Send one PDF in the "file" field',
    });
    return;
  }
  const { status = 500, expose } = err as { status?: number; expose?: boolean };
  if (status >= 500) console.error(err);
  // Only messages we chose to expose reach the user: never SQL or stack traces
  const message = expose && err instanceof Error ? err.message : status >= 500 ? "Something went wrong" : "Bad request";
  res.status(status).json({ error: message });
});

async function start() {
  await failInterruptedUploads();
  warmUpEmbeddings();
  app.listen(config.PORT, () => {
    console.log(`API running on http://localhost:${config.PORT} (docs: /docs)`);
  });
}

start().catch((err) => {
  console.error("Failed to start", err);
  process.exit(1);
});
