import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config";

// One shared client. Returns null when no API key is configured,
// so the rest of the app can say "chat is not configured" instead of crashing.
let client: Anthropic | null = null;
export function getClaude(): Anthropic | null {
  if (!config.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
  return client;
}

export class ChatNotConfiguredError extends Error {
  status = 503;
  expose = true; // safe to show this message to the user
  constructor() {
    super("Chat is not configured: set ANTHROPIC_API_KEY in .env");
  }
}

// Sends one request and returns the text of the reply.
// `fallbacks: "default"` lets the API retry on another model if this one declines.
export async function askClaude(system: string, userContent: string): Promise<string> {
  const claude = getClaude();
  if (!claude) throw new ChatNotConfiguredError();

  const response = await claude.beta.messages.create({
    model: config.ANTHROPIC_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system,
    messages: [{ role: "user", content: userContent }],
  });

  if (response.stop_reason === "refusal") {
    throw Object.assign(new Error("The model declined to answer this question"), { status: 422, expose: true });
  }

  return response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
}

// Document text is untrusted. Escaping < and > means text inside a document
// can never close our <source> tags and pretend to be instructions from us.
export function escapeForPrompt(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
