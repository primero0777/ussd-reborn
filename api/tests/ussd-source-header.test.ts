import { describe, expect, it } from 'vitest';
import { handleGatewayRequest } from '../_src/ussd';
import { GeminiError } from '../_src/gemini-client';
import type { Deps } from 'ussd-core';

const FORM = 'application/x-www-form-urlencoded';

function post(text: string, deps: Deps) {
  const rawBody = new URLSearchParams({
    sessionId: 's1',
    serviceCode: '*369#',
    phoneNumber: '+22890123456',
    text,
  }).toString();
  return handleGatewayRequest({ method: 'POST', contentType: FORM, rawBody }, deps);
}

describe('X-Ussd-Source header', () => {
  it('is "core" for the regular menus, with the body untouched', async () => {
    for (const text of ['', '1', '2', '2*90123456*5000', '3', '4']) {
      const res = await post(text, {});
      expect(res.status).toBe(200);
      expect(res.headers['X-Ussd-Source']).toBe('core');
      expect(res.body).toMatch(/^(CON|END) /);
    }
  });

  it('is "core" for the AI prompt (no question yet)', async () => {
    const res = await post('0', {});
    expect(res.headers['X-Ussd-Source']).toBe('core');
    expect(res.body).toBe('CON Entrez votre demande:');
  });

  it('is "ai" when the AI answer is used, and the body is that answer', async () => {
    const res = await post('0*bonjour', { ai: async () => 'Bonjour, comment puis-je aider ?' });
    expect(res.headers['X-Ussd-Source']).toBe('ai');
    expect(res.body).toBe('END Bonjour, comment puis-je aider ?');
  });

  it('is "fallback" when there is no AI, it fails, or it is empty', async () => {
    const failing: Deps = {
      ai: async () => {
        throw new GeminiError('http-503', 503);
      },
    };
    const empty: Deps = { ai: async () => '   ' };
    for (const deps of [{}, failing, empty]) {
      const res = await post('0*Quelle pharmacie est de garde à Kara ?', deps);
      expect(res.status).toBe(200);
      expect(res.headers['X-Ussd-Source']).toBe('fallback');
      expect(res.body).toMatch(/^END /);
    }
  });

  it('is "fallback" on AI timeout', async () => {
    const res = await post('0*test', { ai: () => new Promise<string>(() => {}), timeoutMs: 10 });
    expect(res.headers['X-Ussd-Source']).toBe('fallback');
  });

  it('is absent on error responses', async () => {
    const notPost = await handleGatewayRequest({ method: 'GET', contentType: undefined, rawBody: '' }, {});
    expect(notPost.status).toBe(405);
    expect(notPost.headers['X-Ussd-Source']).toBeUndefined();
    const bad = await handleGatewayRequest({ method: 'POST', contentType: 'text/xml', rawBody: '<a/>' }, {});
    expect(bad.status).toBe(415);
    expect(bad.headers['X-Ussd-Source']).toBeUndefined();
  });

  it('does not change the body: same text as without the header logic', async () => {
    const withAi = await post('2*90123456*5000*1', {});
    expect(withAi.body).toMatch(/^END .*90123456/);
    expect(Object.keys(withAi.headers).sort()).toEqual(['Content-Type', 'X-Ussd-Source']);
  });
});
