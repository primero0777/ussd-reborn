import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HelpPanel } from '../src/components/HelpPanel';
import type { KeyToken } from '../src/components/Keypad';
import { LcdScreen } from '../src/components/LcdScreen';
import {
  AI_SERVICE_CODE,
  MAIN_SERVICE_CODE,
  useUssdSession,
  type UssdSessionApi,
} from '../src/hooks/useUssdSession';
import { t9Encode } from '../src/t9';
import { installInProcessGateway, typeAndCall, type SentRequest } from './support/in-process-gateway';

let sent: SentRequest[];

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', '');
  sent = installInProcessGateway();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type Hook = ReturnType<typeof renderHook<UssdSessionApi, unknown>>;

/** Presses the on-screen keypad with the timing t9Encode computed. */
function typeWithKeypad(hook: Hook, text: string, start = 0): void {
  for (const tap of t9Encode(text)) {
    act(() => hook.result.current.pressKeypad(tap.key, start + tap.at));
  }
}

describe('T9 multi-tap at the AI free-text prompt (*369*0#)', () => {
  it('turns keypad presses into letters and sends them as the question', async () => {
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, AI_SERVICE_CODE);
    expect(hook.result.current.phase).toBe('session');
    expect(hook.result.current.t9.mode).toBe('Abc');

    typeWithKeypad(hook, 'Pharmacie de garde à Kara ?');
    expect(hook.result.current.replyBuffer).toBe('Pharmacie de garde à Kara ?');

    await act(async () => {
      hook.result.current.call();
    });
    expect(sent.at(-1)!.fields.text).toBe('0*Pharmacie de garde à Kara ?');
    // The next prompt starts clean, in capital mode.
    expect(hook.result.current.replyBuffer).toBe('');
    expect(hook.result.current.t9.mode).toBe('Abc');
  });

  it('cycles letters on repeated presses within 800 ms only', async () => {
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, AI_SERVICE_CODE);
    act(() => hook.result.current.pressKeypad('2', 0));
    act(() => hook.result.current.pressKeypad('2', 100));
    expect(hook.result.current.replyBuffer).toBe('B');
    act(() => hook.result.current.pressKeypad('2', 900)); // 800 ms after the last press
    expect(hook.result.current.replyBuffer).toBe('Ba');
  });
  it('* erases and # switches the mode', async () => {
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, AI_SERVICE_CODE);
    act(() => hook.result.current.pressKeypad('6', 0));
    expect(hook.result.current.replyBuffer).toBe('M');
    act(() => hook.result.current.pressKeypad('*', 50));
    expect(hook.result.current.replyBuffer).toBe('');
    expect(hook.result.current.t9.mode).toBe('Abc');
    act(() => hook.result.current.pressKeypad('#', 60));
    expect(hook.result.current.t9.mode).toBe('abc');
    act(() => hook.result.current.pressKeypad('6', 70));
    expect(hook.result.current.replyBuffer).toBe('m');
  });

  it('leaves the PC keyboard as it was: characters are typed as they are', async () => {
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, AI_SERVICE_CODE);
    for (const ch of 'bus 2') act(() => hook.result.current.pressKey(ch));
    expect(hook.result.current.replyBuffer).toBe('bus 2');
    // A letter typed on the PC keyboard uses up the pending capital.
    act(() => hook.result.current.pressKeypad('6', 0));
    expect(hook.result.current.replyBuffer).toBe('bus 2m');
    act(() => hook.result.current.backspace());
    expect(hook.result.current.replyBuffer).toBe('bus 2');
  });

  it('is not active in the *369# menus, where keys are digits', async () => {
    const hook = renderHook(() => useUssdSession());
    // Before dialling: the keypad types the code.
    for (const key of MAIN_SERVICE_CODE) act(() => hook.result.current.pressKeypad(key as KeyToken, 0));
    expect(hook.result.current.dialBuffer).toBe(MAIN_SERVICE_CODE);
    await act(async () => {
      hook.result.current.call();
    });
    await vi.waitFor(() => expect(hook.result.current.phase).toBe('session'));
    // In the menu, digits are digits and * is a character, not "erase".
    act(() => hook.result.current.pressKeypad('2', 0));
    act(() => hook.result.current.pressKeypad('2', 100));
    expect(hook.result.current.replyBuffer).toBe('22');
    act(() => hook.result.current.pressKeypad('*', 200));
    expect(hook.result.current.replyBuffer).toBe('22*');
  });
});

describe('LCD indicator and input line', () => {
  it('shows abc / Abc in the status bar only while typing text', () => {
    const { container, rerender } = render(<LcdScreen body="Entrez votre demande:" inputMode="Abc" />);
    const mode = () => container.querySelector('.lcd-screen__status .lcd-screen__mode')?.textContent;
    expect(mode()).toBe('Abc');
    rerender(<LcdScreen body="Entrez votre demande:" inputMode="abc" />);
    expect(mode()).toBe('abc');
    rerender(<LcdScreen body="1. Solde" />);
    expect(container.querySelector('.lcd-screen__mode')).toBeNull();
  });

  it('keeps the end of a long entry in view', () => {
    const long = 'abcdefghij klmnopqrstuvwxyz';
    const { container } = render(<LcdScreen body="x" input={long} inputMode="abc" />);
    const shown = container.querySelector('.lcd-screen__input')?.textContent ?? '';
    expect(shown.length).toBe(19);
    expect(long.endsWith(shown)).toBe(true);
  });
});

describe('help panel', () => {
  it('explains the multi-tap entry of the AI mode', () => {
    const { container } = render(<HelpPanel onRun={() => {}} />);
    expect(container.textContent).toContain(
      'In AI mode, type with the keypad like an old phone (press 2 twice = b)',
    );
  });
});
