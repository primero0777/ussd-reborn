import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { historyBuilder } from '../src/lib/history-builder';

// Feature: phone-simulator, Property 7: History_Builder length
describe('History_Builder length invariant', () => {
  it('length equals sum of reply lengths + count - 1 for any non-empty replies', () => {
    // **Validates: Requirements 7.5**
    fc.assert(
      fc.property(fc.array(fc.string(), { minLength: 1 }), (replies) => {
        const sum = replies.reduce((acc, r) => acc + r.length, 0);
        expect(historyBuilder(replies).length).toBe(sum + replies.length - 1);
      }),
      { numRuns: 100 },
    );
  });
});
