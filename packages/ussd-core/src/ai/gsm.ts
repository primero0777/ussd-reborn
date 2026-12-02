/**
 * GSM 03.38 basic default alphabet, without the extension table.
 * The escape code (0x1B) is not a character and is excluded, so the
 * extension characters `[ ] { } \ ~ ^ | €` are not members.
 * Every entry is a single UTF-16 code unit, so `.length` equals the
 * network character count.
 */
const GSM_BASIC_CHARS =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ' +
  'ÆæßÉ !"#¤%&\'()*+,-./' +
  '0123456789:;<=>?' +
  '¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§' +
  '¿abcdefghijklmnopqrstuvwxyzäöñüà';

export const GSM_BASIC: ReadonlySet<string> = new Set(Array.from(GSM_BASIC_CHARS));

/** True when `ch` is exactly one GSM 03.38 basic character. */
export function isGsmBasic(ch: string): boolean {
  return GSM_BASIC.has(ch);
}

/** Characters with a direct ASCII equivalent, checked before straight removal. */
export const ASCII_FOLD: ReadonlyMap<string, string> = new Map<string, string>([
  ['[', '('],
  ['{', '('],
  [']', ')'],
  ['}', ')'],
  ['€', 'EUR'],
  // Typographic quotes
  ['\u2018', "'"],
  ['\u2019', "'"],
  ['\u201A', "'"],
  ['\u201B', "'"],
  ['\u201C', '"'],
  ['\u201D', '"'],
  ['\u201E', '"'],
  ['\u201F', '"'],
  // Dashes
  ['\u2010', '-'],
  ['\u2011', '-'],
  ['\u2012', '-'],
  ['\u2013', '-'],
  ['\u2014', '-'],
  ['\u2015', '-'],
]);
