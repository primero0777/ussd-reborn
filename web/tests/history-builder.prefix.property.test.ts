import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { historyBuilder } from '../src/lib/history-builder';

// Feature: phone-simulator, Property 8: History_Builder prefix
describe('History_Builder prefix property', () => {
  it('output for [...replies, r] starts with output for replies', () => {
    // **Validates: Requirements 7.6**
    fc.assert(
      fc.property(fc.array(fc.string()), fc.string(), (replies, r) => {
        expect(historyBuilder([...replies, r]).startsWith(historyBuilder(replies))).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
