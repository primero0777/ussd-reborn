import type { AiFunction } from 'ussd-core';
import { SYSTEM_PROMPT } from './system-prompt';

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
// Stable "flash" model id, checked against the Gemini API models docs.
const DEFAULT_MODEL = 'gemini-3.8-flash';
const REQUEST_TIMEOUT_MS = 5000;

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
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = (await res.json()) as GeminiResponseShape;
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== 'string' || text === '') throw new Error('Gemini: no text in response');
      return text;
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
