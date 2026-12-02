import type { UssdResponse } from './types';

export type RespondFn = (type: 'CON' | 'END', body: string) => UssdResponse;

/**
 * Builds a validated USSD response. Throws if the full string
 * (`${type} ${body}`) exceeds 182 characters; handleUssd catches the throw.
 */
export function respond(type: 'CON' | 'END', body: string): UssdResponse {
  const full = `${type} ${body}`;
  if (full.length > 182) throw new Error(`USSD response exceeds 182 chars: ${full.length}`);
  return { type, body };
}
