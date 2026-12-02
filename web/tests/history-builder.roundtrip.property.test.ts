import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { historyBuilder } from '../src/lib/history-builder';

// Feature: phone-simulator, Property 6: History_Builder round trip
describe('History_Builder round trip', () => {
  it('splitting on "*" returns the original non-empty replies (no "*" in replies)', () => {
    // **Validates: Requirements 7.4**
    // Non-empty only: [] yields "" and "".split('*') is [""], so the round trip does not apply.
    const reply = fc.string().filter((s) => !s.includes('*'));
    fc.assert(
      fc.property(fc.array(reply, { minLength: 1 }), (replies) => {
        expect(historyBuilder(replies).split('*')).toEqual(replies);
      }),
      { numRuns: 100 },
    );
  });
});
