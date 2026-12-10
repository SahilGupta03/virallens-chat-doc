import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Load the .env file from the project root (two folders up from src/)
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  ANTHROPIC_API_KEY: z.string().optional(),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default("http://localhost:3000"),
});

// Crash early with a clear message if something is missing
export const config = envSchema.parse(process.env);