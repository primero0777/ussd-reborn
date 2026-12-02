// Feature: phone-simulator, Requirement 11.8-11.9: LCD grid enumeration over the real Core.
import { describe, expect, test } from 'vitest';
import { handleUssd } from 'ussd-core';
// Core data files are read directly so a new route or city is enumerated automatically.
import { BUS_ROUTES } from '../../packages/ussd-core/src/data/bus-schedules';
import { PHARMACIES } from '../../packages/ussd-core/src/data/pharmacies';
import { MOCK_ACCOUNT } from '../../packages/ussd-core/src/data/accounts';
import { wrap } from '../src/lib/wrap';
import { LCD_COLUMNS, LCD_LINES } from '../src/components/LcdScreen';

const VALID_NUMBER = '70123456';
const VALID_AMOUNT = '5000';

/** An id that is not a bus route or a pharmacy city in the current data. */
function unusedId(ids: string[]): string {
  let n = 9;
  while (ids.includes(String(n))) n++;
  return String(n);
}

/** Every `text` reachable from the Core's menu tree, including error and edge branches. */
function enumerateReachableTexts(): string[] {
  const texts: string[] = [
    '', // main menu
    '5', // invalid root option
    '9*1', // invalid root option with extra segments
    '1', // balance
    '1*1', // balance, over-depth
  ];

  // Transfer (option 2).
  const overBalance = String(MOCK_ACCOUNT.balance + 1);
  texts.push(
    '2',
    '2*123', // invalid number
    '2*abcdefgh', // invalid number (letters)
    `2*${VALID_NUMBER}`,
    `2*${VALID_NUMBER}*0`, // zero amount
    `2*${VALID_NUMBER}*abc`, // invalid amount
    `2*${VALID_NUMBER}*${overBalance}`, // insufficient balance
    `2*${VALID_NUMBER}*${MOCK_ACCOUNT.balance}`, // whole balance
    `2*${VALID_NUMBER}*${VALID_AMOUNT}`, // confirmation prompt
    `2*${VALID_NUMBER}*${VALID_AMOUNT}*1`, // confirm
    `2*${VALID_NUMBER}*${VALID_AMOUNT}*2`, // cancel
    `2*${VALID_NUMBER}*${VALID_AMOUNT}*9`, // other reply cancels
    `2*${VALID_NUMBER}*${VALID_AMOUNT}*1*1`, // over-depth
    `2*${VALID_NUMBER}*${MOCK_ACCOUNT.balance}*1`, // confirm, largest amount
  );

  // Bus (option 3): list, every route, invalid route, over-depth.
  const routeIds = BUS_ROUTES.map((r) => r.id);
  texts.push('3', ...routeIds.map((id) => `3*${id}`), `3*${unusedId(routeIds)}`, '3*1*1');

  // Pharmacies (option 4): list, every city, invalid city, over-depth.
  const cityIds = PHARMACIES.map((c) => c.id);
  texts.push('4', ...cityIds.map((id) => `4*${id}`), `4*${unusedId(cityIds)}`, '4*1*1');

  // AI stub (option 0): prompt, reply, over-depth.
  texts.push('0', '0*bonjour', '0*a*b');

  return texts;
}

/**
 * Numbers in a text, in order. A French-formatted amount ("25 000") is one number;
 * a hard-wrapped "70123456" would show up as two ("7012", "3456").
 */
function numbers(text: string): string[] {
  return text.match(/\d+(?: \d{3}(?!\d))*/g) ?? [];
}

describe('LCD grid', () => {
  test('grid constants are 20 columns by 10 lines', () => {
    expect(LCD_COLUMNS).toBe(20);
    expect(LCD_LINES).toBe(10);
  });

  test('every bus route and pharmacy city is enumerated', () => {
    const texts = enumerateReachableTexts();
    for (const r of BUS_ROUTES) expect(texts).toContain(`3*${r.id}`);
    for (const c of PHARMACIES) expect(texts).toContain(`4*${c.id}`);
  });

  test.each(enumerateReachableTexts())('response to text=%j fits the 20x10 grid', (text) => {
    const { body } = handleUssd({ text });
    // A real menu response, not the Core's catch-all for an internal error.
    expect(body).not.toBe('Erreur technique. Réessayez.');
    const lines = wrap(body, LCD_COLUMNS);

    expect(lines.length).toBeLessThanOrEqual(LCD_LINES);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(LCD_COLUMNS);
    }

    // No number is cut across two lines: the wrapped lines hold exactly the body's numbers.
    expect(lines.flatMap(numbers)).toEqual(numbers(body));

    // No word that fits on a line is cut.
    const words = body.split(/\s+/).filter((w) => w !== '' && w.length <= LCD_COLUMNS);
    for (const word of words) {
      expect(lines.some((line) => line.includes(word))).toBe(true);
    }

    // Wrapping only moves line breaks: no character is lost or added.
    expect(lines.join('').replace(/\s/g, '')).toBe(body.replace(/\s/g, ''));
  });

  test('the transfer confirmation keeps the recipient number on one line', () => {
    const { body } = handleUssd({ text: `2*${VALID_NUMBER}*${VALID_AMOUNT}` });
    const lines = wrap(body, LCD_COLUMNS);

    expect(lines.some((line) => line.includes(VALID_NUMBER))).toBe(true);
    expect(lines.some((line) => line.includes('5 000 FCFA'))).toBe(true);
  });

  test('a word longer than 20 characters is the only thing cut', () => {
    expect(wrap('a'.repeat(25), LCD_COLUMNS)).toEqual(['a'.repeat(20), 'a'.repeat(5)]);
    expect(wrap('Envoyer 5 000 FCFA à 70123456?', LCD_COLUMNS)).toEqual([
      'Envoyer 5 000 FCFA à',
      '70123456?',
    ]);
  });
});
