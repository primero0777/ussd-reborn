import { act, waitFor, type RenderHookResult } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { handleGatewayRequest } from '../../../api/_src/ussd';
import type { UssdSessionApi } from '../../src/hooks/useUssdSession';

/** One request the Session_Hook sent, as decoded by the gateway. */
export type SentRequest = {
  url: string;
  method: string | undefined;
  fields: Record<string, string>;
  status: number;
  responseBody: string;
};

/**
 * Replaces `fetch` with an in-process transport to the real API handler
 * (`handleGatewayRequest` from api/_src/ussd.ts), which calls the real Core.
 * Only the network hop is replaced; nothing in the API or the Core is mocked.
 */
export function installInProcessGateway(): SentRequest[] {
  const sent: SentRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const rawBody = String(init?.body ?? '');
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const res = await handleGatewayRequest({
        method: init?.method,
        contentType: headers['Content-Type'],
        rawBody,
      });
      sent.push({
        url: String(input),
        method: init?.method,
        fields: Object.fromEntries(new URLSearchParams(rawBody)),
        status: res.status,
        responseBody: res.body,
      });
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        headers: new Headers(res.headers),
        text: async () => res.body,
      } as unknown as Response;
    }),
  );
  return sent;
}

type Hook = RenderHookResult<UssdSessionApi, unknown>;

/** Types `chars` key by key (same handler as the Keypad), then presses Call and waits for the reply. */
export async function typeAndCall(hook: Hook, chars: string): Promise<void> {
  for (const ch of chars) {
    act(() => hook.result.current.pressKey(ch));
  }
  await act(async () => {
    hook.result.current.call();
  });
  await waitFor(() => expect(hook.result.current.getState().phase).not.toBe('loading'));
}
