import type { UssdResponse } from 'ussd-core';

export type GatewayHttpResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

/** Where a 200 answer came from: the Core menus, the AI, or the built-in fallback answer. */
export type UssdSource = 'core' | 'ai' | 'fallback';

export const SOURCE_HEADER = 'X-Ussd-Source';

/** Builds the Africa's Talking plain-text reply (`CON ...` / `END ...`) from a Core response. */
export function formatGatewayResponse(
  result: UssdResponse,
  source: UssdSource = 'core',
): GatewayHttpResponse {
  return {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', [SOURCE_HEADER]: source },
    body: `${result.type} ${result.body}`,
  };
}
