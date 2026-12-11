import { ApiError, GoogleGenAI } from "@google/genai";
import { config } from "./config";

// All LLM calls go through this one file. Switching provider (e.g. to a paid
// tier or another vendor) means changing only this file.
// Current choice: Google Gemini (free tier). See README for the privacy trade-off.

let client: GoogleGenAI | null = null;

export function isLlmConfigured(): boolean {
  return Boolean(config.GEMINI_API_KEY);
}

function getClient(): GoogleGenAI {
  if (!config.GEMINI_API_KEY) throw new ChatNotConfiguredError();
  client ??= new GoogleGenAI({
    apiKey: config.GEMINI_API_KEY,
    // The SDK retries 5 times by default, which can keep a user waiting for minutes.
    // We don't retry: if a model is slow or busy we switch to the fallback model.
    // Worst case is 2 models x 20 s = 40 s, which stays under the web proxy's
    // timeout (proxyTimeout in frontend/next.config.ts).
    httpOptions: { timeout: 20_000, retryOptions: { attempts: 1 } },
  });
  return client;
}

// Errors with expose = true are shown to the user as-is (see index.ts)
export class ChatNotConfiguredError extends Error {
  status = 503;
  expose = true;
  constructor() {
    super("Chat is not configured: set GEMINI_API_KEY in .env");
  }
}

function userFacingError(message: string, status: number): Error {
  return Object.assign(new Error(message), { status, expose: true });
}

// "Try again later" errors from the provider: overloaded, rate-limited, timed out.
// Our own timeout (httpOptions.timeout) shows up as an AbortError, not an ApiError.
function isTemporary(err: unknown): boolean {
  if (err instanceof Error && err.name === "AbortError") return true;
  return err instanceof ApiError && [429, 500, 503, 504].includes(err.status);
}

function describe(err: unknown): string {
  return err instanceof ApiError ? String(err.status) : "timeout";
}

// Sends one request and returns the text of the reply.
// If the main model is busy, the same request is sent to the fallback model.
export async function askLlm(system: string, userContent: string): Promise<string> {
  const models = [config.GEMINI_MODEL, config.GEMINI_FALLBACK_MODEL];
  let lastError: unknown;

  for (const model of models) {
    try {
      const response = await getClient().models.generateContent({
        model,
        contents: userContent,
        config: {
          systemInstruction: system,
          temperature: 0, // same question + same sources -> same answer
        },
      });
      if (response.promptFeedback?.blockReason) {
        throw userFacingError("The AI service declined to answer this question.", 422);
      }
      return (response.text ?? "").trim();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        throw userFacingError("The AI service rejected the API key. Check GEMINI_API_KEY.", 503);
      }
      if (!isTemporary(err)) throw err;
      console.warn(`LLM model ${model} unavailable (${describe(err)}), trying next`);
      lastError = err;
    }
  }

  const status = lastError instanceof ApiError && lastError.status === 429 ? 429 : 503;
  throw userFacingError("The AI service is busy right now (free tier). Try again in a minute.", status);
}

// Document text is untrusted. Escaping < and > means text inside a document
// can never close our <source> tags and pretend to be instructions from us.
export function escapeForPrompt(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
