import { describe, test, expect } from 'vitest';
import fc from 'fast-check';
import { handleUssd, handleUssdAsync } from '../src';
import { isGsmBasic } from '../src/ai/gsm';
import type { AiFunction } from '../src';

// ---- Shared helpers (tasks 6.2-6.4 append to this file) ----

const RUNS = 100;

/** Raw model outputs: arbitrary strings, full Unicode, and very long strings (> 10 000 chars). */
export const aiOutput: fc.Arbitrary<string> = fc.oneof(
  fc.string(),
  fc.fullUnicodeString(),
  fc
    .tuple(fc.string({ minLength: 1, maxLength: 50 }), fc.integer({ min: 10_001, max: 12_000 }))
    .map(([chunk, len]) => chunk.repeat(Math.ceil(len / chunk.length)).slice(0, len)),
);

/** Non-blank questions: blank questions re-prompt with CON and never reach the AI. */
export const question: fc.Arbitrary<string> = fc.string().filter((q) => q.trim() !== '');

export function stubReturning(output: string): AiFunction {
  return async () => output;
}

export function assertSafeEnd(r: { type: string; body: string }): void {
  expect(r.type).toBe('END');
  expect(`END ${r.body}`.length).toBeLessThanOrEqual(182);
  for (const ch of Array.from(r.body)) {
    expect(isGsmBasic(ch), `non-GSM char U+${ch.codePointAt(0)!.toString(16)}`).toBe(true);
  }
}

describe('AI path properties', () => {
  test('Property 1: AI-path responses are always safe END responses', async () => {
    // **Validates: Requirements 1.6, 2.4, 3.7, 3.9, 11.1**
    await fc.assert(
      fc.asyncProperty(question, aiOutput, async (q, output) => {
        const r = await handleUssdAsync({ text: `0*${q}` }, { ai: stubReturning(output) });
        assertSafeEnd(r);
      }),
      { numRuns: RUNS },
    );
  });

  test('Property 3: Transfer success text is unreachable from the AI path', async () => {
    // **Validates: Requirements 6.2, 6.3, 11.2**
    const fold = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const forbidden = fold('Transfert confirmé');

    // "Transfert confirmé" with random casing and accent on/off, optionally with noise around it.
    const transferVariant = fc
      .tuple(
        fc.array(fc.boolean(), { minLength: 18, maxLength: 18 }),
        fc.boolean(),
        fc.string(),
        fc.string(),
      )
      .map(([upperFlags, accent, pre, post]) => {
        const base = accent ? 'Transfert confirmé' : 'Transfert confirme';
        const cased = Array.from(base)
          .map((c, i) => (upperFlags[i] ? c.toUpperCase() : c.toLowerCase()))
          .join('');
        return `${pre}${cased}${post}`;
      });

    const output = fc.oneof(aiOutput, transferVariant);

    await fc.assert(
      fc.asyncProperty(question, output, async (q, out) => {
        const r = await handleUssdAsync({ text: `0*${q}` }, { ai: stubReturning(out) });
        expect(fold(r.body)).not.toContain(forbidden);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('AI failure-mode properties', () => {
  const GENERIC_ERROR = 'Erreur technique. Réessayez.';

  const assertDegraded = (r: { type: string; body: string }) => {
    expect(r.type).toBe('END');
    expect(`END ${r.body}`.length).toBeLessThanOrEqual(182);
    expect(r.body).not.toContain('Erreur technique');
    expect(r.body).not.toBe(GENERIC_ERROR);
  };

  test('Property 4: Failure modes never produce the generic technical error, and always resolve', async () => {
    // **Validates: Requirements 1.6, 5.1, 5.2, 5.3, 5.4, 5.5, 11.3**
    const fast: fc.Arbitrary<{ ai?: AiFunction }> = fc.constantFrom<{ ai?: AiFunction }>(
      {},
      { ai: undefined },
      {
        ai: () => {
          throw new Error('sync boom');
        },
      },
      { ai: () => Promise.reject(new Error('rejected')) },
      { ai: async () => '' },
      { ai: (async () => undefined) as unknown as AiFunction },
    );

    await fc.assert(
      fc.asyncProperty(question, fast, async (q, deps) => {
        assertDegraded(await handleUssdAsync({ text: `0*${q}` }, deps));
      }),
      { numRuns: RUNS },
    );

    // Never settles: short deadline, fewer runs to keep test time small.
    await fc.assert(
      fc.asyncProperty(question, async (q) => {
        const r = await handleUssdAsync(
          { text: `0*${q}` },
          { ai: () => new Promise<string>(() => {}), timeoutMs: 20 },
        );
        assertDegraded(r);
      }),
      { numRuns: 25 },
    );
  }, 30_000);
});

describe('Delegation properties', () => {
  test('Property 2: Non-AI inputs delegate exactly to the synchronous handler', async () => {
    // **Validates: Requirements 1.2, 1.3, 11.4**
    const nonAiText = fc.string().filter((t) => !t.startsWith('0*'));
    const depsArb = fc.constantFrom<{ ai?: AiFunction }>(
      {},
      { ai: undefined },
      {
        ai: () => {
          throw new Error('must not be called');
        },
      },
    );

    await fc.assert(
      fc.asyncProperty(nonAiText, depsArb, async (text, deps) => {
        expect(await handleUssdAsync({ text }, deps)).toEqual(handleUssd({ text }));
      }),
      { numRuns: RUNS },
    );
  });
});
