import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeGeminiAi, makeGeminiAiFromEnv } from '../_src/gemini-client';

const FAKE_KEY = 'fake-key-DO-NOT-LOG-123456';

function okResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

describe('gemini-client', () => {
  let spies: ReturnType<typeof vi.spyOn>[];

  beforeEach(() => {
    spies = (['log', 'error', 'warn', 'info'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
  });

  afterEach(() => {
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toContain(FAKE_KEY);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends the key in x-goog-api-key, not the URL, and returns first candidate text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okResponse({
        candidates: [
          { content: { parts: [{ text: 'Bonjour' }] } },
          { content: { parts: [{ text: 'Autre' }] } },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const ai = makeGeminiAi({ apiKey: FAKE_KEY, model: 'test-model' });
    await expect(ai('salut')).resolves.toBe('Bonjour');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain(FAKE_KEY);
    expect(url).not.toContain('key=');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(FAKE_KEY);
  });

  it('rejects on non-2xx without leaking the key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 500 })));
    const err = await makeGeminiAi({ apiKey: FAKE_KEY })('x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).not.toContain(FAKE_KEY);
  });

  it('rejects when the response has no text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({ candidates: [] })));
    await expect(makeGeminiAi({ apiKey: FAKE_KEY })('x')).rejects.toThrow();
  });

  it('rejects when the request is aborted after 5 s', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      ),
    );
    const p = makeGeminiAi({ apiKey: FAKE_KEY })('x');
    const assertion = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(4999);
    let settled = false;
    p.catch(() => {}).finally(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
  });

  it('makeGeminiAiFromEnv returns undefined without fetch when the key is missing', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('GEMINI_API_KEY', '');
    expect(makeGeminiAiFromEnv()).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('makeGeminiAiFromEnv returns a function when the key is set', () => {
    vi.stubEnv('GEMINI_API_KEY', FAKE_KEY);
    expect(typeof makeGeminiAiFromEnv()).toBe('function');
  });
});
