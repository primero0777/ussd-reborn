import { describe, test, expect } from 'vitest';
import fc from 'fast-check';
import { matchFallback } from '../src/ai/fallback-matcher';

const fold = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

describe('fallback matcher properties', () => {
  /**
   * Property 6: Fallback matcher determinism
   * **Validates: Requirements 4.9, 6.4, 11.5**
   */
  test('Property 6: deterministic and never contains "Transfert confirmé"', () => {
    const inputs = fc.oneof(fc.string(), fc.fullUnicodeString());
    fc.assert(
      fc.property(inputs, (question) => {
        const a = matchFallback(question);
        const b = matchFallback(question);
        expect(b).toBe(a);
        expect(fold(a)).not.toContain('transfert confirme');
      }),
      { numRuns: 200 },
    );
  });
});
