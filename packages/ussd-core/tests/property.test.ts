import { describe, test, expect } from 'vitest';
import fc from 'fast-check';
import { handleUssd } from '../src';
import { MOCK_ACCOUNT } from '../src/data/accounts';

/**
 * Explicit whitelist of GSM 03.38 characters allowed in a response body:
 * the full Basic Character Set (incl. \n and \r) plus the extension table.
 *
 * NOTE: lowercase `ç` is deliberately ABSENT. GSM 03.38 only contains the
 * uppercase `Ç`; lowercase c-cedilla is not in the basic set, so it must never
 * reach the handset. Likewise `ê ô â î û ë ï` are not in the set.
 */
export const GSM_ALLOWED: ReadonlySet<string> = new Set([
  // Basic set (ESC 0x1B excluded: it only introduces the extension table)
  ...'@£$¥èéùìòÇ\nØø\rÅå',
  ...'\u0394_\u03A6\u0393\u039B\u03A9\u03A0\u03A8\u03A3\u0398\u039E', // Δ _ Φ Γ Λ Ω Π Ψ Σ Θ Ξ
  ...'ÆæßÉ !"#¤%&\'()*+,-./',
  ...'0123456789:;<=>?¡',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿',
  ...'abcdefghijklmnopqrstuvwxyzäöñüà',
  // Extension table (reached through ESC)
  '\f', '^', '{', '}', '\\', '[', '~', ']', '|', '\u20AC', // \f ^ { } \ [ ~ ] | €
]);

const FORBIDDEN_PATTERN =
  /[êôâîûëïç]|[\u2192\u2190\u21D2]|\u202F|[\u201C\u201D\u2018\u2019]/u;
const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

const VALID_NUMBER = /^\d{8}$/;
const MAX_OVER_AMOUNT = 999_999;

// Arbitrary 1 — unrestricted: empty, letters, "***", very long, Unicode.
const anyText = fc.string();

// Named building blocks shared by arbitraries 2 and 3.
const validNum = fc.stringMatching(VALID_NUMBER);

const invalidNum = fc
  .oneof(
    fc.stringMatching(/^\d{1,7}$/), // too short
    fc.stringMatching(/^\d{9,12}$/), // too long
    fc.stringMatching(/^[a-zA-Z]{1,10}$/), // letters
    fc.stringMatching(/^\d{7}[a-z]$/), // 8 chars but not all digits
    fc.string(), // anything else
  )
  .filter((s) => !VALID_NUMBER.test(s));

const validAmt = fc.integer({ min: 1, max: MOCK_ACCOUNT.balance }).map(String);
const overAmt = fc
  .integer({ min: MOCK_ACCOUNT.balance + 1, max: MAX_OVER_AMOUNT })
  .map(String);
const invalidAmt = fc.constantFrom('0', '-1', '00', 'abc', '', '25000abc');
const reply = fc.oneof(fc.constant('1'), fc.constant('2'), fc.string());

// Arbitrary 2 — structured, realistic dial paths (0 to 6 segments).
const realisticText = fc
  .array(
    fc.oneof(
      fc.constantFrom('0', '1', '2', '3', '4'), // root menu options
      validNum,
      invalidNum,
      validAmt,
      invalidAmt,
      overAmt,
      fc.constantFrom('1', '2'), // confirmation replies
      fc.string(), // random noise
    ),
    { minLength: 0, maxLength: 6 },
  )
  .map((segs) => segs.join('*'));

// Arbitrary 3 — transfer flow: full 4-segment attempt plus its 1..4 segment prefixes.
const amount = fc.oneof(validAmt, overAmt, invalidAmt);
const number = fc.oneof(validNum, invalidNum);

const transferFlow = fc.oneof(
  fc.constant('2'),
  fc.tuple(fc.constant('2'), number).map((segs) => segs.join('*')),
  fc.tuple(fc.constant('2'), number, amount).map((segs) => segs.join('*')),
  fc.tuple(fc.constant('2'), number, amount, reply).map((segs) => segs.join('*')),
);

// Provisional smoke test; task 8.2 adds the correctness properties on top.
describe('property test arbitraries (smoke)', () => {
  const arbitraries = [
    ['anyText', anyText],
    ['realisticText', realisticText],
    ['transferFlow', transferFlow],
    ['validNum', validNum],
    ['invalidNum', invalidNum],
    ['validAmt', validAmt],
    ['overAmt', overAmt],
    ['invalidAmt', invalidAmt],
    ['reply', reply],
  ] as const;

  for (const [label, arb] of arbitraries) {
    test(`${label} only produces strings`, () => {
      for (const value of fc.sample(arb, 50)) {
        expect(typeof value).toBe('string');
      }
    });
  }

  test('invalidNum never produces a valid 8-digit number', () => {
    for (const value of fc.sample(invalidNum, 50)) {
      expect(value).not.toMatch(VALID_NUMBER);
    }
  });
});

// Correctness properties 1-6, each its own fc.assert, run on each arbitrary.
const propertyArbitraries = [
  ['anyText', anyText],
  ['realisticText', realisticText],
  ['transferFlow', transferFlow],
] as const;

const NUM_RUNS = 1000;

for (const [label, arb] of propertyArbitraries) {
  describe(`correctness properties - ${label}`, () => {
    // Feature: ussd-session-engine, Property 1: type validity
    // **Validates: Requirements 12.1**
    test(`Property 1 (type validity) - ${label}`, () => {
      fc.assert(
        fc.property(arb, (text) => {
          const r = handleUssd({ text });
          expect(['CON', 'END']).toContain(r.type);
        }),
        { numRuns: NUM_RUNS },
      );
    });

    // Feature: ussd-session-engine, Property 2: length invariant
    // **Validates: Requirements 12.2**
    test(`Property 2 (length invariant) - ${label}`, () => {
      fc.assert(
        fc.property(arb, (text) => {
          const r = handleUssd({ text });
          expect(`${r.type} ${r.body}`.length).toBeLessThanOrEqual(182);
        }),
        { numRuns: NUM_RUNS },
      );
    });

    // Feature: ussd-session-engine, Property 3: no-throw guarantee
    // **Validates: Requirements 12.3**
    test(`Property 3 (no-throw) - ${label}`, () => {
      fc.assert(
        fc.property(arb, (text) => {
          expect(() => handleUssd({ text })).not.toThrow();
        }),
        { numRuns: NUM_RUNS },
      );
    });

    // Feature: ussd-session-engine, Property 4: transfer-safety
    // Non-vacuous: transferFlow reaches the success branch (e.g. "2*<num>*<amt>*1"). The positive direction is covered in transfer.test.ts.
    // **Validates: Requirements 12.4**
    test(`Property 4 (transfer safety) - ${label}`, () => {
      fc.assert(
        fc.property(arb, (text) => {
          const r = handleUssd({ text });
          if (r.type === 'END' && r.body.includes('Transfert confirmé')) {
            const segs = text.split('*');
            expect(segs).toHaveLength(4);
            expect(segs[0]).toBe('2');
            expect(segs[1]).toMatch(/^\d{8}$/);
            expect(segs[2]).toMatch(/^[1-9]\d*$/);
            expect(Number(segs[2])).toBeLessThanOrEqual(MOCK_ACCOUNT.balance);
            expect(segs[3]).toBe('1');
          }
        }),
        { numRuns: NUM_RUNS },
      );
    });

    // Feature: ussd-session-engine, Property 5: determinism
    // **Validates: Requirements 12.5**
    test(`Property 5 (determinism) - ${label}`, () => {
      fc.assert(
        fc.property(arb, (text) => {
          const r = handleUssd({ text });
          expect(handleUssd({ text })).toEqual(r);
        }),
        { numRuns: NUM_RUNS },
      );
    });

    // Feature: ussd-session-engine, Property 6: GSM character-set compliance
    // **Validates: Requirements 12.8**
    test(`Property 6 (GSM character set) - ${label}`, () => {
      fc.assert(
        fc.property(arb, (text) => {
          const { body } = handleUssd({ text });
          for (const ch of body) {
            expect(GSM_ALLOWED.has(ch), `char U+${ch.codePointAt(0)!.toString(16)} not in GSM_ALLOWED`).toBe(true);
          }
          expect(body).not.toMatch(FORBIDDEN_PATTERN);
          expect(body).not.toMatch(EMOJI_PATTERN);
        }),
        { numRuns: NUM_RUNS },
      );
    });
  });
}
