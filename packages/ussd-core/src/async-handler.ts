import { buildPrompt } from './ai/prompt-builder';
import { sanitize } from './ai/sanitizer';
import { matchFallback } from './ai/fallback-matcher';
import { handleUssd } from './handle-ussd';
import { respond } from './respond';
import type { Deps, UssdRequest, UssdResponse } from './types';

const DEFAULT_TIMEOUT_MS = 5000;
const TIMEOUT = Symbol('timeout');

/** Accent- and case-insensitive check for the transfer success text. */
function containsTransferSuccess(text: string): boolean {
  const folded = text
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase();
  return folded.includes('transfert confirme');
}

function fallback(question: string, deps: Deps, reason: string): string {
  try {
    deps.onSource?.('fallback');
    deps.onFallback?.(reason);
  } catch {
    // A failing observer must not change the answer.
  }
  return matchFallback(question);
}

/** Never throws and never rejects: every AI failure mode resolves to the fallback answer. */
async function resolveAnswer(question: string, deps: Deps): Promise<string> {
  const ai = deps.ai;
  if (ai === undefined) return fallback(question, deps, 'missing-key');

  let timer: ReturnType<typeof setTimeout> | undefined;
  let raw: unknown;
  try {
    const prompt = buildPrompt(question);
    const timeout = new Promise<typeof TIMEOUT>((resolve) => {
      timer = setTimeout(() => resolve(TIMEOUT), deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    });
    raw = await Promise.race([ai(prompt), timeout]);
  } catch (err) {
    const reason = (err as { reason?: unknown } | null)?.reason;
    return fallback(question, deps, typeof reason === 'string' ? reason : 'error');
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }

  if (raw === TIMEOUT) return fallback(question, deps, 'timeout');
  if (typeof raw !== 'string' || raw.trim() === '') return fallback(question, deps, 'empty');

  const sanitized = sanitize(raw);
  if (sanitized === '') return fallback(question, deps, 'empty');
  if (containsTransferSuccess(sanitized)) return fallback(question, deps, 'rejected');
  try {
    deps.onSource?.('ai');
  } catch {
    // A failing observer must not change the answer.
  }
  return sanitized;
}

/**
 * Async entry point. Only `0*<question>` takes the AI path; everything else
 * is delegated unchanged to handleUssd. Holds no state between calls.
 */
export async function handleUssdAsync(req: UssdRequest, deps: Deps): Promise<UssdResponse> {
  try {
    const match = /^0\*([\s\S]*)$/.exec(req.text);
    if (match === null) return handleUssd(req);

    const question = match[1] ?? '';
    if (question.trim() === '') return { type: 'CON', body: 'Entrez votre demande:' };

    const answer = await resolveAnswer(question, deps);
    return respond('END', answer);
  } catch {
    return { type: 'END', body: 'Erreur technique. Réessayez.' };
  }
}
