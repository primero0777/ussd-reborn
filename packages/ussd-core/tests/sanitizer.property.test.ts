import { describe, test } from 'vitest';
import fc from 'fast-check';
import { sanitize } from '../src/ai/sanitizer';

describe('sanitizer properties', () => {
  // Feature: ai-assistant, Property 5: sanitizer idempotence
  // **Validates: Requirements 3.8, 11.5**
  test('sanitize(sanitize(s)) === sanitize(s) for any string', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.fullUnicodeString()), (s) => {
        const once = sanitize(s);
        return sanitize(once) === once;
      }),
      { numRuns: 300 },
    );
  });
});
