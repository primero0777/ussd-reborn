import { ASCII_FOLD, GSM_BASIC } from './gsm';

const BODY_BUDGET = 182 - 'END '.length;
const COMBINING_MARKS = /\p{Mn}/u;

/** Maps one code point to its GSM-basic replacement, or '' when it must be dropped. */
function mapCodePoint(ch: string): string {
  if (GSM_BASIC.has(ch)) return ch;
  const folded = ASCII_FOLD.get(ch);
  if (folded !== undefined) return folded;
  return '';
}

function foldToGsmBasic(raw: string): string {
  // Compose first so precomposed GSM letters (é, è, à, ...) survive as-is.
  let out = '';
  for (const ch of raw.normalize('NFC')) {
    const direct = mapCodePoint(ch);
    if (direct !== '') {
      out += direct;
      continue;
    }
    // Not directly representable: decompose (NFD) and drop combining marks,
    // so e.g. "ê" becomes "e". Characters with no equivalent yield nothing.
    for (const part of ch.normalize('NFD')) {
      if (COMBINING_MARKS.test(part)) continue;
      out += mapCodePoint(part);
    }
  }
  return out;
}

function truncateToBudget(body: string, budget: number): string {
  if (body.length <= budget) return body;
  const space = body.lastIndexOf(' ', budget);
  const cut = space > 0 ? body.slice(0, space) : body.slice(0, budget);
  return cut.trim();
}

/**
 * Turns raw AI text into a GSM-safe single-line body such that `END ${body}`
 * is at most 182 characters. Pure and idempotent.
 */
export function sanitize(raw: string): string {
  const folded = foldToGsmBasic(raw);
  const collapsed = folded.replace(/\s+/gu, ' ').trim();
  return truncateToBudget(collapsed, BODY_BUDGET);
}
