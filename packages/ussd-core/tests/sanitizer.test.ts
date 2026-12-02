import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/ai/sanitizer';

const BODY_BUDGET = 182 - 'END '.length;

describe('sanitize: extension characters (3.1, 3.2)', () => {
  it('maps [ ] { } to parentheses and € to EUR', () => {
    expect(sanitize('a[b]c{d}e')).toBe('a(b)c(d)e');
    expect(sanitize('5€')).toBe('5EUR');
  });

  it('removes \\ ~ ^ |', () => {
    expect(sanitize('a\\b~c^d|e')).toBe('abcde');
  });

  it('drops emoji and lone surrogates', () => {
    expect(sanitize('Salut 😀 ami')).toBe('Salut ami');
    expect(sanitize('a\uD83Db')).toBe('ab');
  });

  it('drops control characters', () => {
    expect(sanitize('a\u0001b\u0007c\u001Bd')).toBe('abcd');
  });

  it('keeps GSM basic accented letters and folds others', () => {
    expect(sanitize('é è à ù Ç')).toBe('é è à ù Ç');
    expect(sanitize('ê')).toBe('e');
  });
});

describe('sanitize: whitespace (3.3)', () => {
  it('collapses spaces and line breaks and trims', () => {
    expect(sanitize('  a \n\n b\r\n c   ')).toBe('a b c');
  });

  it('returns an empty string for blank input', () => {
    expect(sanitize(' \n  ')).toBe('');
  });
});

describe('sanitize: budget (3.4, 3.5, 11.6)', () => {
  it('keeps a body that makes `END ` + body exactly 182 characters whole', () => {
    const body = 'x'.repeat(BODY_BUDGET);
    const out = sanitize(body);
    expect(out).toBe(body);
    expect(`END ${out}`.length).toBe(182);
  });

  it('truncates on a word boundary when one character over budget', () => {
    const first = 'x'.repeat(100);
    const raw = `${first} ${'y'.repeat(BODY_BUDGET - 100 - 1 + 1)}`;
    expect(raw.length).toBe(BODY_BUDGET + 1);
    const out = sanitize(raw);
    expect(out).toBe(first);
    expect(`END ${out}`.length).toBeLessThanOrEqual(182);
  });

  it('hard-truncates at the limit when there is no word boundary', () => {
    const out = sanitize('x'.repeat(BODY_BUDGET + 20));
    expect(out).toBe('x'.repeat(BODY_BUDGET));
    expect(`END ${out}`.length).toBe(182);
  });
});
