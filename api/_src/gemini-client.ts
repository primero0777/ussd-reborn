import type { AiFunction } from 'ussd-core';
import { SYSTEM_PROMPT } from './system-prompt';

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
// gemini-3.8-flash answers 503 (overloaded) persistently and 2.5-* models return 404 for new users;
// 3.5-flash-lite is the replacement the API itself recommends.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 5000;

/** Why a Gemini call failed. eason is one of: http-<status>, timeout, empty, error. */
export class GeminiError extends Error {
  constructor(
    readonly reason: string,
    readonly status?: number,
    readonly apiMessage?: string,
  ) {
    super(`Gemini `);
  }
}

export type GeminiConfig = { apiKey: string; model?: string };

type GeminiResponseShape = {
  candidates?: { content?: { parts?: { text?: unknown }[] } }[];
};

/** Builds an AiFunction from an explicit config. Reads no environment. */
export function makeGeminiAi(config: GeminiConfig): AiFunction {
  const model =
    config.model !== undefined && config.model.trim() !== '' ? config.model.trim() : DEFAULT_MODEL;
  const url = `${GEMINI_ENDPOINT_BASE}/${encodeURIComponent(model)}:generateContent`;

  return async function geminiAi(prompt: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 80 },
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        let apiMessage: string | undefined;
        try {
          const body = (await res.json()) as { error?: { message?: unknown } };
          if (typeof body.error?.message === 'string') apiMessage = body.error.message;
        } catch {
          // Non-JSON error body: keep the status only.
        }
        throw new GeminiError(`http-${res.status}`, res.status, apiMessage);
      }
      const data = (await res.json()) as GeminiResponseShape;
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== 'string' || text === '') throw new GeminiError('empty');
      return text;
    } catch (err) {
      if (err instanceof GeminiError) throw err;
      if (controller.signal.aborted) throw new GeminiError('timeout');
      throw new GeminiError('error');
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Returns undefined when GEMINI_API_KEY is unset or empty. */
export function makeGeminiAiFromEnv(): AiFunction | undefined {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey === undefined || apiKey === '') return undefined;
  return makeGeminiAi({ apiKey, model: process.env.GEMINI_MODEL });
}
