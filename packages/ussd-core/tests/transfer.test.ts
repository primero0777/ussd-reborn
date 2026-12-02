import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { handleUssd } from '../src';
import { MOCK_ACCOUNT } from '../src/data/accounts';

const BAL = MOCK_ACCOUNT.balance;
const NUM_INVALID = { type: 'END', body: 'Numéro invalide. Transfert annulé.' };
const AMOUNT_INVALID = { type: 'END', body: 'Montant invalide. Transfert annulé.' };
const INSUFFICIENT = { type: 'END', body: 'Solde insuffisant. Transfert annulé.' };

describe('transfer', () => {
  it('"2" prompts for the recipient (CON, French)', () => {
    const r = handleUssd({ text: '2' });
    expect(r.type).toBe('CON');
    expect(r.body).toMatch(/num[ée]ro/i);
  });

  it('"2*70123456" prompts for the amount (CON, French)', () => {
    const r = handleUssd({ text: '2*70123456' });
    expect(r.type).toBe('CON');
    expect(r.body).toMatch(/montant/i);
  });

  it.each(['2*abc', '2*7012345', '2*701234567'])('"%s" -> invalid number', (text) => {
    expect(handleUssd({ text })).toEqual(NUM_INVALID);
  });

  it('"2*70123456*5000" -> confirmation prompt', () => {
    const r = handleUssd({ text: '2*70123456*5000' });
    expect(r.type).toBe('CON');
    expect(r.body).toContain('5 000 FCFA');
    expect(r.body).toContain('70123456');
    expect(r.body).toContain('1. Confirmer');
    expect(r.body).toContain('2. Annuler');
  });

  it.each(['2*70123456*0', '2*70123456*-1', '2*70123456*25000abc', '2*70123456*05000'])(
    '"%s" -> invalid amount',
    (text) => {
      expect(handleUssd({ text })).toEqual(AMOUNT_INVALID);
    },
  );

  it('amount equal to balance -> confirmation prompt', () => {
    const r = handleUssd({ text: `2*70123456*${BAL}` });
    expect(r.type).toBe('CON');
    expect(r.body).toContain('1. Confirmer');
  });

  it('amount = balance + 1 -> insufficient balance', () => {
    expect(handleUssd({ text: `2*70123456*${BAL + 1}` })).toEqual(INSUFFICIENT);
  });

  it('30-digit amount -> insufficient balance without throwing', () => {
    const text = `2*70123456*${'9'.repeat(30)}`;
    expect(() => handleUssd({ text })).not.toThrow();
    expect(handleUssd({ text })).toEqual(INSUFFICIENT);
  });

  it('"2*70123456*5000*1" -> confirmed', () => {
    const r = handleUssd({ text: '2*70123456*5000*1' });
    expect(r.type).toBe('END');
    expect(r.body).toContain('Transfert confirmé');
    expect(r.body).toContain('5 000 FCFA');
    expect(r.body).toContain('70123456');
  });

  it.each(['2*70123456*5000*2', '2*70123456*5000*0', '2*70123456*5000*'])(
    '"%s" -> cancelled',
    (text) => {
      const r = handleUssd({ text });
      expect(r).toEqual({ type: 'END', body: 'Transfert annulé.' });
      expect(r.body).not.toContain('Transfert confirmé');
    },
  );

  it.each([
    ['2*abc*5000*1', NUM_INVALID],
    ['2*70123456*0*1', AMOUNT_INVALID],
    ['2*70123456*25001*1', INSUFFICIENT],
  ])('step-4 revalidation "%s"', (text, expected) => {
    const r = handleUssd({ text });
    expect(r).toEqual(expected);
    expect(r.body).not.toContain('Transfert confirmé');
  });

  it('"2*70123456*5000*1*1" (5 segments) -> Choix invalide.', () => {
    expect(handleUssd({ text: '2*70123456*5000*1*1' })).toEqual({
      type: 'END',
      body: 'Choix invalide.',
    });
  });
});

describe('transfer properties', () => {
  const validNum = fc.stringMatching(/^\d{8}$/);
  const validAmt = fc.integer({ min: 1, max: BAL }).map(String);
  const nonConfirmReply = fc.string().filter((s) => s !== '1' && !s.includes('*'));

  // Validates: Requirements 6.7, 6.9, 12.4
  it('valid number + valid amount + "1" always confirms', () => {
    fc.assert(
      fc.property(validNum, validAmt, (num, amt) => {
        const r = handleUssd({ text: `2*${num}*${amt}*1` });
        expect(r.type).toBe('END');
        expect(r.body).toContain('Transfert confirmé');
      }),
      { numRuns: 1000 },
    );
  });

  // Validates: Requirements 6.7, 6.9, 12.4
  it('valid number + valid amount + non-"1" reply never confirms and cancels', () => {
    fc.assert(
      fc.property(validNum, validAmt, nonConfirmReply, (num, amt, reply) => {
        const r = handleUssd({ text: `2*${num}*${amt}*${reply}` });
        expect(r.body).not.toContain('Transfert confirmé');
        expect(r).toEqual({ type: 'END', body: 'Transfert annulé.' });
      }),
      { numRuns: 1000 },
    );
  });
});
