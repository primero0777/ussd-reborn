import { describe, it, expect } from 'vitest';
import { formatFcfa } from '../src/format';

describe('formatFcfa', () => {
  it('formats 25000 as "25 000 FCFA"', () => {
    expect(formatFcfa(25000)).toBe('25 000 FCFA');
  });

  it('formats 1000 as "1 000 FCFA"', () => {
    expect(formatFcfa(1000)).toBe('1 000 FCFA');
  });

  it('formats 500 as "500 FCFA"', () => {
    expect(formatFcfa(500)).toBe('500 FCFA');
  });

  it('formats 0 as "0 FCFA"', () => {
    expect(formatFcfa(0)).toBe('0 FCFA');
  });

  it('uses U+0020 as separator, never a non-breaking space', () => {
    const out = formatFcfa(25000);
    expect(out.charCodeAt(2)).toBe(0x20);
    expect(out).not.toMatch(/[\u00A0\u202F\u2009]/);
    // Only printable ASCII is allowed (GSM 7-bit safe subset)
    expect(out).toMatch(/^[\x20-\x7E]+$/);
  });
});
