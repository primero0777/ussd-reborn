import { describe, expect, it } from 'vitest';
import { matchFallback } from '../src/ai/fallback-matcher';
import { isGsmBasic } from '../src/ai/gsm';

const FR_TRANSFER = "Pour envoyer de l'argent, composez *369# puis 2.";
const FR_BALANCE = 'Pour consulter votre solde, composez *369# puis 1.';
const FR_PHARMACY = 'Pour voir les pharmacies de garde, composez *369# puis 4.';
const FR_BUS = 'Pour voir les horaires de bus, composez *369# puis 3.';

const EN_TRANSFER = 'To send money, dial *369# then 2 (Transfert).';
const EN_BALANCE = 'To check your balance, dial *369# then 1 (Solde).';
const EN_PHARMACY = 'For on-duty pharmacies, dial *369# then 4 (Pharmacies).';
const EN_BUS = 'For bus times, dial *369# then 3 (Horaires bus).';
const EN_HELP =
  'Dial *369#: 1 Solde (balance), 2 Transfert (send money), 3 Horaires bus (bus times), 4 Pharmacies.';

describe('fallback matcher: English keywords answer in English', () => {
  it.each([
    ['send', EN_TRANSFER],
    ['I want to send money to my brother', EN_TRANSFER],
    ['How do I transfer money?', EN_TRANSFER],
    ['transfer', EN_TRANSFER],
    ['money', EN_TRANSFER],
    ['balance', EN_BALANCE],
    ['What is my balance?', EN_BALANCE],
    ['bus schedule', EN_BUS],
    ['What is the bus schedule to Kara?', EN_BUS],
    ['pharmacy', EN_PHARMACY],
    ['Which pharmacy is on duty in Kara?', EN_PHARMACY],
    ['I need medicine', EN_PHARMACY],
  ])('%s', (question, answer) => {
    expect(matchFallback(question)).toBe(answer);
  });

  it('is case-insensitive', () => {
    expect(matchFallback('SEND MONEY')).toBe(EN_TRANSFER);
    expect(matchFallback('Pharmacy?')).toBe(EN_PHARMACY);
  });

  it('keeps the same priority: transfer > balance > pharmacy > bus', () => {
    expect(matchFallback('send my balance')).toBe(EN_TRANSFER);
    expect(matchFallback('balance pharmacy')).toBe(EN_BALANCE);
    expect(matchFallback('the pharmacy near the bus')).toBe(EN_PHARMACY);
  });

  it('gives English help for an English question without a keyword', () => {
    expect(matchFallback('Hello, what can you do for me?')).toBe(EN_HELP);
  });
});

describe('fallback matcher: French stays French', () => {
  it.each([
    ['envoyer', FR_TRANSFER],
    ['Quel est mon solde ?', FR_BALANCE],
    ['Quelle pharmacie est de garde à Kara ?', FR_PHARMACY],
    ['Horaires du bus pour Kara', FR_BUS],
    ['Mes virements', FR_TRANSFER],
  ])('%s', (question, answer) => {
    expect(matchFallback(question)).toBe(answer);
  });

  it('defaults to French when the language is unclear', () => {
    expect(matchFallback('bus')).toBe(FR_BUS);
    expect(matchFallback('Kara')).toBe(FR_BUS);
    expect(matchFallback('xyz')).toBe(matchFallback(''));
    expect(matchFallback('')).toMatch(/^Composez/);
  });

  it('mixed question with equal evidence stays French', () => {
    // "send" (English) against "solde" (French): tie, French wins; the intent is still the transfer.
    expect(matchFallback('send solde')).toBe(FR_TRANSFER);
  });
});

describe('English answers', () => {
  const answers = [EN_TRANSFER, EN_BALANCE, EN_PHARMACY, EN_BUS, EN_HELP];

  it('are all reachable', () => {
    expect([
      matchFallback('send money'),
      matchFallback('my balance'),
      matchFallback('pharmacy'),
      matchFallback('bus schedule'),
      matchFallback('what can you do'),
    ]).toEqual(answers);
  });

  it.each(answers)('are GSM basic, point to a menu and fit the body limit: %s', (a) => {
    for (const ch of Array.from(a)) expect(isGsmBasic(ch)).toBe(true);
    expect(`END ${a}`.length).toBeLessThanOrEqual(182);
    expect(a).toContain('*369#');
  });

  it('never claim a transfer happened', () => {
    for (const a of answers) {
      expect(a.toLowerCase()).not.toContain('confirm');
    }
  });
});
