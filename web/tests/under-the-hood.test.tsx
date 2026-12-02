import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnderTheHood } from '../src/components/UnderTheHood';
import {
  AI_SERVICE_CODE,
  MAIN_SERVICE_CODE,
  useUssdSession,
  type TraceEntry,
} from '../src/hooks/useUssdSession';
import { installInProcessGateway, typeAndCall } from './support/in-process-gateway';

const entry = (over: Partial<TraceEntry> = {}): TraceEntry => ({
  id: 1,
  text: '2*90123456*5000',
  response: 'CON Confirmer le transfert ?',
  status: 200,
  ms: 42,
  source: 'core',
  ...over,
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('UnderTheHood panel', () => {
  it('shows a hint before any request', () => {
    render(<UnderTheHood trace={[]} />);
    expect(screen.getByRole('heading', { name: 'Under the hood' })).toBeTruthy();
    expect(screen.getByText(/to watch each request and reply/)).toBeTruthy();
  });

  it('shows the request, the raw reply and the duration', () => {
    const { container } = render(<UnderTheHood trace={[entry()]} />);
    const text = container.querySelector('.hood__body')?.textContent ?? '';
    expect(text).toContain('POST /api/ussd');
    expect(text).toContain('text="2*90123456*5000"');
    expect(text).toContain('CON Confirmer le transfert ?');
    expect(text).toContain('42 ms');
    expect(container.querySelector('.hood__badge')).toBeNull();
  });

  it('lists the newest exchange first', () => {
    const { container } = render(
      <UnderTheHood trace={[entry({ id: 1, text: 'first' }), entry({ id: 2, text: 'second' })]} />,
    );
    const items = [...container.querySelectorAll('.hood__entry')].map((li) => li.textContent);
    expect(items[0]).toContain('second');
    expect(items[1]).toContain('first');
  });

  it('shows an AI or FALLBACK badge only for those sources', () => {
    const { container } = render(
      <UnderTheHood
        trace={[
          entry({ id: 1, source: 'ai' }),
          entry({ id: 2, source: 'fallback' }),
          entry({ id: 3, source: null }),
        ]}
      />,
    );
    const badges = [...container.querySelectorAll('.hood__badge')].map((b) => b.textContent);
    expect(badges.sort()).toEqual(['AI', 'FALLBACK']);
  });

  it('reports failed requests without a status 200 note for good ones', () => {
    const { container } = render(
      <UnderTheHood trace={[entry({ id: 1, response: 'HTTP 500', status: 500 })]} />,
    );
    expect(container.textContent).toContain('HTTP 500');
    cleanup();
    const ok = render(<UnderTheHood trace={[entry()]} />);
    expect(ok.container.textContent).not.toContain('HTTP 200');
  });

  it('is open by default on desktop and collapses with the button', () => {
    const { container } = render(<UnderTheHood trace={[entry()]} />);
    const button = screen.getByRole('button', { name: 'Hide' });
    const body = container.querySelector('.hood__body') as HTMLElement;
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(body.hidden).toBe(false);
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Show' }).getAttribute('aria-expanded')).toBe('false');
    expect(body.hidden).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(body.hidden).toBe(false);
  });

  it('starts collapsed on a mobile viewport', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 599px') }));
    const { container } = render(<UnderTheHood trace={[entry()]} />);
    expect((container.querySelector('.hood__body') as HTMLElement).hidden).toBe(true);
    expect(screen.getByRole('button', { name: 'Show' })).toBeTruthy();
  });
});

describe('protocol trace recorded by the session hook', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', '');
  });

  it('records text, raw reply, status, duration and source for each request', async () => {
    installInProcessGateway();
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, MAIN_SERVICE_CODE);
    await typeAndCall(hook, '2');
    await typeAndCall(hook, '90123456');
    const trace = hook.result.current.trace;
    expect(trace.map((t) => t.text)).toEqual(['', '2', '2*90123456']);
    for (const t of trace) {
      expect(t.response).toMatch(/^(CON|END) /);
      expect(t.status).toBe(200);
      expect(t.source).toBe('core');
      expect(t.ms).toBeGreaterThanOrEqual(0);
    }
  });

  it('marks AI-mode answers with the source reported by the API', async () => {
    installInProcessGateway();
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, AI_SERVICE_CODE);
    await typeAndCall(hook, 'besoin aide');
    const trace = hook.result.current.trace;
    expect(trace[0]!.source).toBe('core');
    expect(trace[1]!.text).toBe('0*besoin aide');
    expect(trace[1]!.source).toBe('fallback'); // no key in tests
  });

  it('starts a fresh trace for a new session', async () => {
    installInProcessGateway();
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, MAIN_SERVICE_CODE);
    await typeAndCall(hook, '1');
    expect(hook.result.current.trace).toHaveLength(2);
    act(() => hook.result.current.end()); // leave the END screen
    expect(hook.result.current.trace).toHaveLength(2); // still visible until the next dial
    await typeAndCall(hook, MAIN_SERVICE_CODE);
    expect(hook.result.current.trace.map((t) => t.text)).toEqual(['']);
  });

  it('records a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const hook = renderHook(() => useUssdSession());
    await typeAndCall(hook, MAIN_SERVICE_CODE);
    expect(hook.result.current.trace).toHaveLength(1);
    expect(hook.result.current.trace[0]).toMatchObject({ response: '(no response)', status: null, source: null });
  });
});
