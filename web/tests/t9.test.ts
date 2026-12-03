import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { KeyToken } from '../src/components/Keypad';
import {
  T9_CHARSET,
  T9_CYCLES,
  T9_INITIAL,
  T9_TIMEOUT_MS,
  t9Decode,
  t9Encode,
  t9Press,
  type T9State,
  type T9Tap,
} from '../src/t9';
import { GSM_BASIC } from '../../packages/ussd-core/src/ai/gsm';

/** Presses `keys` 100 ms apart (so each one counts as a quick repeat of the previous). */
const quick = (keys: string, start = 0): T9Tap[] =>
  [...keys].map((key, i) => ({ key: key as KeyToken, at: start + i * 100 }));

const text = (taps: T9Tap[]) => t9Decode(taps).text;

describe('multi-tap cycling', () => {
  it('starts the first letter in capital (Abc) and goes back to lower case', () => {
    expect(text(quick('2'))).toBe('A');
    expect(text(quick('22'))).toBe('B');
    // The capital was used up by the first letter.
    expect(t9Decode(quick('2')).mode).toBe('abc');
    expect(text([...quick('2'), { key: '2', at: 1000 }, { key: '2', at: 1100 }])).toBe('Ab');
  });

  it('cycles each key through its characters and wraps around', () => {
    // `#` first, so the letters come out in lower case.
    for (const [key, cycle] of Object.entries(T9_CYCLES)) {
      const taps: T9Tap[] = [{ key: '#' as KeyToken, at: 0 }];
      cycle!.forEach((ch, i) => {
        taps.push({ key: key as KeyToken, at: 100 * (i + 1) });
        expect(t9Decode(taps).text).toBe(ch);
      });
      // One more tap goes back to the first character.
      taps.push({ key: key as KeyToken, at: 100 * (cycle!.length + 1) });
      expect(t9Decode(taps).text).toBe(cycle![0]);
    }
  });

  it('has the cycles of the specification', () => {
    expect(T9_CYCLES['2']).toEqual(['a', 'b', 'c', 'à']);
    expect(T9_CYCLES['3']).toEqual(['d', 'e', 'f', 'é', 'è']);
    expect(T9_CYCLES['4']).toEqual(['g', 'h', 'i']);
    expect(T9_CYCLES['5']).toEqual(['j', 'k', 'l']);
    expect(T9_CYCLES['6']).toEqual(['m', 'n', 'o']);
    expect(T9_CYCLES['7']).toEqual(['p', 'q', 'r', 's']);
    expect(T9_CYCLES['8']).toEqual(['t', 'u', 'v', 'ù']);
    expect(T9_CYCLES['9']).toEqual(['w', 'x', 'y', 'z']);
    expect(T9_CYCLES['0']).toEqual([' ', '0']);
    expect(T9_CYCLES['1']).toEqual(['.', ',', '?', '!', "'", '-', '1']);
  });

  it('cycles when the repeat is under 800 ms and validates the letter from 800 ms', () => {
    const at = (gap: number) => text([{ key: '6', at: 0 }, { key: '6', at: gap }]);
    expect(at(T9_TIMEOUT_MS - 1)).toBe('N');
    expect(at(T9_TIMEOUT_MS)).toBe('Mm');
  });

  it('validates the letter when another key is pressed', () => {
    expect(text([{ key: '4', at: 0 }, { key: '4', at: 100 }, { key: '5', at: 200 }, { key: '4', at: 300 }])).toBe('Hjg');
  });

  it('types space then 0 on the 0 key, and punctuation then 1 on the 1 key', () => {
    expect(text([{ key: '#', at: 0 }, ...quick('0', 10)])).toBe(' ');
    expect(text([{ key: '#', at: 0 }, ...quick('00', 10)])).toBe('0');
    expect(text(quick('1'))).toBe('.');
    expect(text(quick('1111111'))).toBe('1');
    expect(text(quick('11111'))).toBe("'");
  });

  it('types the accented letters of the GSM alphabet', () => {
    const lower = (keys: string) => text([{ key: '#', at: 0 }, ...quick(keys, 10)]);
    expect(lower('2222')).toBe('à');
    expect(lower('33333')).toBe('è');
    expect(lower('3333')).toBe('é');
    expect(lower('8888')).toBe('ù');
    // É is a GSM capital, È is not and stays lower case.
    expect(text(quick('3333'))).toBe('É');
    expect(text(quick('33333'))).toBe('è');
  });
});

describe('# and *', () => {
  it('# switches between abc and Abc and validates the letter being typed', () => {
    let s: T9State = T9_INITIAL;
    expect(s.mode).toBe('Abc');
    s = t9Press(s, '#', 0);
    expect(s.mode).toBe('abc');
    s = t9Press(s, '#', 10);
    expect(s.mode).toBe('Abc');
    s = t9Press(s, '2', 20);
    s = t9Press(s, '#', 30); // validates "A" and arms the capital again
    s = t9Press(s, '2', 40); // a new letter, not a cycle to "B"
    expect(s.text).toBe('AA');
    expect(s.mode).toBe('abc');
  });

  it('a capital is typed with # in the middle of a text', () => {
    // "bus Kara": b u s, space, K (capital), a r a
    expect(text(t9Encode('bus Kara'))).toBe('bus Kara');
    expect(t9Encode('bus Kara').some((t) => t.key === '#')).toBe(true);
  });

  it('* erases the last character, including the one being typed', () => {
    expect(text([...quick('22'), { key: '*', at: 300 }])).toBe('');
    const ab = t9Encode('ab');
    expect(text([...ab, { key: '*', at: 5000 }])).toBe('a');
    expect(text([...ab, { key: '*', at: 5000 }, { key: '*', at: 5100 }, { key: '*', at: 5200 }])).toBe('');
  });

  it('erasing everything starts again in Abc', () => {
    const s = t9Decode([{ key: '#', at: 0 }, ...quick('2', 10), { key: '*', at: 500 }]);
    expect(s.text).toBe('');
    expect(s.mode).toBe('Abc');
  });

});

describe('GSM only', () => {
  it('every character of the keypad is a GSM basic character', () => {
    for (const ch of T9_CHARSET) expect(GSM_BASIC.has(ch)).toBe(true);
  });

  it('refuses characters that are not on the keypad', () => {
    expect(() => t9Encode('ê')).toThrow(RangeError);
    expect(() => t9Encode('À')).toThrow(RangeError);
    expect(() => t9Encode('5')).toThrow(RangeError);
  });
});

describe('round trip: encode to taps, then decode', () => {
  const keypadText = fc
    .array(fc.constantFrom(...T9_CHARSET), { maxLength: 60 })
    .map((chars) => chars.join(''));

  it('gives back any string made of keypad characters (minimal pauses)', () => {
    fc.assert(
      fc.property(keypadText, (s) => {
        expect(t9Decode(t9Encode(s)).text).toBe(s);
      }),
      { numRuns: 300 },
    );
  });

  it('gives back the same string when a full pause is taken after every character', () => {
    fc.assert(
      fc.property(keypadText, (s) => {
        expect(t9Decode(t9Encode(s, { alwaysPause: true })).text).toBe(s);
      }),
      { numRuns: 300 },
    );
  });

  it('is not disturbed by time shifting all the taps', () => {
    fc.assert(
      fc.property(keypadText, fc.integer({ min: 0, max: 1_000_000 }), (s, offset) => {
        const shifted = t9Encode(s).map((t) => ({ ...t, at: t.at + offset }));
        expect(t9Decode(shifted).text).toBe(s);
      }),
      { numRuns: 100 },
    );
  });

  it('* after a typed text removes exactly its last character', () => {
    fc.assert(
      fc.property(keypadText, (s) => {
        const taps = t9Encode(s);
        const last = taps.length > 0 ? taps[taps.length - 1]!.at : 0;
        const erased = t9Decode([...taps, { key: '*', at: last + 50 }]).text;
        expect(erased).toBe([...s].slice(0, -1).join(''));
      }),
      { numRuns: 200 },
    );
  });

  it('only ever produces keypad characters, whatever the taps', () => {
    const tap = fc.record({
      key: fc.constantFrom(...('0123456789*#'.split('') as KeyToken[])),
      at: fc.integer({ min: 0, max: 5000 }),
    });
    fc.assert(
      fc.property(fc.array(tap, { maxLength: 80 }), (taps) => {
        const sorted = [...taps].sort((a, b) => a.at - b.at);
        for (const ch of t9Decode(sorted).text) expect(T9_CHARSET.includes(ch)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
