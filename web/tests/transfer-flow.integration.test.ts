// Feature: phone-simulator, Requirement 13: full transfer flow, in-process, real Core.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handleUssd } from 'ussd-core';
import { historyBuilder } from '../src/lib/history-builder';
import {
  API_PATH,
  MAIN_SERVICE_CODE,
  MOCK_PHONE_NUMBER,
  useUssdSession,
} from '../src/hooks/useUssdSession';
import { installInProcessGateway, typeAndCall, type SentRequest } from './support/in-process-gateway';

const RECIPIENT = '70123456';
const AMOUNT = '5000';

let sent: SentRequest[];

beforeEach(() => {
  sent = installInProcessGateway();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Dials `*369#` and submits `replies`, checking each step against History_Builder and the real Core. */
async function runTransfer(replies: string[], expectedTypes: Array<'CON' | 'END'>) {
  const hook = renderHook(() => useUssdSession());

  // 13.1: dial *369# then Call shows the Core's main menu.
  await typeAndCall(hook, MAIN_SERVICE_CODE);
  expect(sent).toHaveLength(1);
  expect(sent[0].fields.text).toBe('');
  expect(hook.result.current.phase).toBe('session');
  expect(hook.result.current.lastBody).toBe(handleUssd({ text: '' }).body);

  for (let i = 0; i < replies.length; i++) {
    await typeAndCall(hook, replies[i]);
    const text = historyBuilder(replies.slice(0, i + 1));
    const core = handleUssd({ text });

    expect(sent).toHaveLength(i + 2);
    expect(sent[i + 1].fields.text).toBe(text);
    expect(core.type).toBe(expectedTypes[i]);
    expect(hook.result.current.lastBody).toBe(core.body);
    expect(hook.result.current.phase).toBe(core.type === 'CON' ? 'session' : 'end');
  }

  // Every request goes to /api/ussd with the same session fields.
  for (const req of sent) {
    expect(req.url).toBe(API_PATH);
    expect(req.method).toBe('POST');
    expect(req.status).toBe(200);
    expect(req.fields.serviceCode).toBe(MAIN_SERVICE_CODE);
    expect(req.fields.phoneNumber).toBe(MOCK_PHONE_NUMBER);
    expect(req.fields.sessionId).toBe(sent[0].fields.sessionId);
  }
  expect(sent[0].fields.sessionId).not.toBe('');

  return hook;
}

describe('transfer flow through the real API handler and Core', () => {
  test('confirm branch: "" -> "2" -> "2*70123456" -> "2*70123456*5000" -> "...*1" (END)', async () => {
    const hook = await runTransfer(['2', RECIPIENT, AMOUNT, '1'], ['CON', 'CON', 'CON', 'END']);

    expect(sent.map((r) => r.fields.text)).toEqual([
      '',
      '2',
      '2*70123456',
      '2*70123456*5000',
      '2*70123456*5000*1',
    ]);
    // 13.5: success message from the Core, End_State.
    expect(hook.result.current.lastBody).toContain('confirmé');
    expect(hook.result.current.lastBody).toContain(RECIPIENT);
    expect(hook.result.current.phase).toBe('end');

    // 13.7: any key from the End_State returns to idle, with no new request.
    act(() => hook.result.current.pressKey('5'));
    expect(hook.result.current.phase).toBe('idle');
    expect(hook.result.current.dialBuffer).toBe('');
    expect(hook.result.current.replies).toEqual([]);
    expect(sent).toHaveLength(5);
  });

  test('cancel branch: replying 2 at the confirmation prompt sends "2*70123456*5000*2" (END)', async () => {
    const hook = await runTransfer(['2', RECIPIENT, AMOUNT, '2'], ['CON', 'CON', 'CON', 'END']);

    expect(sent[sent.length - 1].fields.text).toBe('2*70123456*5000*2');
    // 13.6: cancellation message from the Core, End_State, no success message.
    expect(hook.result.current.lastBody).toBe(handleUssd({ text: '2*70123456*5000*2' }).body);
    expect(hook.result.current.lastBody).not.toContain('confirmé');
    expect(hook.result.current.phase).toBe('end');

    // 13.7: a PC key outside the keypad set also returns to idle.
    act(() => hook.result.current.anyKey());
    expect(hook.result.current.phase).toBe('idle');
    expect(sent).toHaveLength(5);
  });

  test('a new dial after the End_State starts a new session id', async () => {
    const hook = await runTransfer(['2', RECIPIENT, AMOUNT, '1'], ['CON', 'CON', 'CON', 'END']);
    const firstId = sent[0].fields.sessionId;

    act(() => hook.result.current.anyKey());
    await typeAndCall(hook, MAIN_SERVICE_CODE);

    expect(sent[sent.length - 1].fields.text).toBe('');
    expect(sent[sent.length - 1].fields.sessionId).not.toBe(firstId);
  });
});
