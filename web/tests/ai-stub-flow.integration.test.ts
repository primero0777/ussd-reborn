// Feature: phone-simulator, Requirement 14: AI stub flow, in-process, real Core.
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handleUssd, handleUssdAsync } from 'ussd-core';
import { AI_SERVICE_CODE, useUssdSession } from '../src/hooks/useUssdSession';
import { installInProcessGateway, typeAndCall, type SentRequest } from './support/in-process-gateway';

let sent: SentRequest[];

beforeEach(() => {
  // No real key: the gateway must take the deterministic fallback path.
  vi.stubEnv('GEMINI_API_KEY', '');
  sent = installInProcessGateway();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('AI stub flow through the real API handler and Core', () => {
  test('dial *369*0# sends "0" and shows the free-text prompt; a reply sends "0*<reply>" and ends', async () => {
    const hook = renderHook(() => useUssdSession());

    // 14.1
    await typeAndCall(hook, AI_SERVICE_CODE);
    expect(sent).toHaveLength(1);
    expect(sent[0].fields.text).toBe('0');
    expect(sent[0].fields.serviceCode).toBe(AI_SERVICE_CODE);
    const prompt = handleUssd({ text: '0' });
    expect(prompt.type).toBe('CON');
    expect(hook.result.current.phase).toBe('session');
    expect(hook.result.current.lastBody).toBe(prompt.body);

    // 14.2 + 14.3: free text is accepted because the dialled code is *369*0#.
    const reply = 'besoin aide';
    await typeAndCall(hook, reply);
    expect(sent).toHaveLength(2);
    expect(sent[1].fields.text).toBe(`0*${reply}`);
    expect(sent[1].fields.sessionId).toBe(sent[0].fields.sessionId);
    const answer = await handleUssdAsync({ text: `0*${reply}` }, {});
    expect(answer.type).toBe('END');
    expect(hook.result.current.lastBody).toBe(answer.body);
    expect(hook.result.current.phase).toBe('end');
  });

  test('a digit-only reply also sends "0*<reply>"', async () => {
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, AI_SERVICE_CODE);
    await typeAndCall(hook, '42');

    expect(sent.map((r) => r.fields.text)).toEqual(['0', '0*42']);
    expect(hook.result.current.phase).toBe('end');
  });
});
