import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Load the .env file from the project root (two folders up from src/)
dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash"),
  // Used when the main model is overloaded (free tier often returns 503 "high demand")
  GEMINI_FALLBACK_MODEL: z.string().default("gemini-3.5-flash-lite"),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  // Where uploaded PDFs are stored (git-ignored)
  UPLOAD_DIR: z.string().default(path.resolve(__dirname, "../../uploads")),
  MAX_UPLOAD_MB: z.coerce.number().default(20),
  MAX_PAGES: z.coerce.number().default(500),
  // Chunks less similar than this to the question are ignored.
  // If nothing passes, the answer is "not found" and the LLM is never called.
  // A coarse filter only: drops clearly unrelated chunks. The real "not found" check is
  // the LLM (NOT_FOUND rule) plus the citation check in routes/chat.ts.
  // bge-small scores are compressed: on a real resume, relevant questions scored 0.46-0.58.
  MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.4),
});

// Crash early with a clear message if something is missing
export const config = envSchema.parse(process.env);
