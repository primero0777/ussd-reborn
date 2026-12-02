import type { UssdResponse } from 'ussd-core';

export type GatewayHttpResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

/** Builds the Africa's Talking plain-text reply (`CON ...` / `END ...`) from a Core response. */
export function formatGatewayResponse(result: UssdResponse): GatewayHttpResponse {
  return {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: `${result.type} ${result.body}`,
  };
}
