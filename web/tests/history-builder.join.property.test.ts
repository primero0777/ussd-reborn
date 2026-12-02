import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { historyBuilder } from '../src/lib/history-builder';

// Feature: phone-simulator, Property 5: History_Builder join
describe('History_Builder join', () => {
  it('equals replies.join("*") for any replies without "*"', () => {
    // **Validates: Requirements 7.2, 7.3**
    const reply = fc.string().filter((s) => !s.includes('*'));
    fc.assert(
      fc.property(fc.array(reply), (replies) => {
        expect(historyBuilder(replies)).toBe(replies.join('*'));
      }),
      { numRuns: 100 },
    );
  });
});
