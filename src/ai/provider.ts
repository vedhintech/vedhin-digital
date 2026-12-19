// ONE interface for all AI. Switching provider = config change (AI_PROVIDER), not code change.
import type { Env } from "../types";
import { GeminiProvider } from "./gemini";

export interface ProductDraft {
  name: string;
  description: string;
  category: string;
}

export interface UsageInfo {
  inputTokens: number;
  outputTokens: number;
}

export interface AiProvider {
  readonly name: string;
  draftProductFromPhoto(image: { mime: string; base64: string }): Promise<{ draft: ProductDraft; usage: UsageInfo }>;
  classifyIntent(text: string): Promise<{ intent: string; usage: UsageInfo }>;
  /** Translate short bot text. Returns null when no real AI is configured (caller falls back to English). */
  translate(text: string, target: string): Promise<{ text: string | null; usage: UsageInfo }>;
  /** Speech to text for a seller voice note (Hindi, English, Hinglish, other Indian languages). Null when unavailable. */
  transcribe(audio: { mime: string; base64: string }): Promise<{ text: string | null; usage: UsageInfo }>;
  /** Last-resort answer for a shop chat question, using only the shop facts given. Null when no AI is configured. */
  answerShop(question: string, facts: string, language: string): Promise<{ text: string | null; usage: UsageInfo }>;
}

export class StubAiProvider implements AiProvider {
  readonly name = "stub";
  async draftProductFromPhoto() {
    return {
      draft: { name: "New product", description: "Add a description.", category: "other" },
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }
  async classifyIntent(text: string) {
    return { intent: text.trim() ? "unknown" : "empty", usage: { inputTokens: 0, outputTokens: 0 } };
  }
  async translate() {
    return { text: null, usage: { inputTokens: 0, outputTokens: 0 } };
  }
  async transcribe() {
    return { text: null, usage: { inputTokens: 0, outputTokens: 0 } };
  }
  async answerShop() {
    return { text: null, usage: { inputTokens: 0, outputTokens: 0 } };
  }
}

export function getAiProvider(env: Env): AiProvider {
  switch (env.AI_PROVIDER) {
    case "stub":
      return new StubAiProvider();
    case "gemini":
      return env.GEMINI_API_KEY ? new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined) : new StubAiProvider();
    // A "claude" provider (Haiku) plugs in here later with no other code change.
    default:
      return new StubAiProvider();
  }
}
