import { describe, expect, it } from 'vitest';
import { matchFallback } from '../src/ai/fallback-matcher';
import { isGsmBasic } from '../src/ai/gsm';

const TRANSFER = "Pour envoyer de l'argent, composez *369# puis 2.";
const BALANCE = 'Pour consulter votre solde, composez *369# puis 1.';
const PHARMACY = 'Pour voir les pharmacies de garde, composez *369# puis 4.';
const BUS = 'Pour voir les horaires de bus, composez *369# puis 3.';
const DEFAULT_HELP = 'Composez *369# : 1 Solde, 2 Transfert, 3 Horaires bus, 4 Pharmacies.';

describe('matchFallback intents', () => {
  it('transfer', () => expect(matchFallback('Je veux envoyer de l’argent')).toBe(TRANSFER));
  it('balance', () => expect(matchFallback('Quel est mon solde ?')).toBe(BALANCE));
  it('pharmacy', () => expect(matchFallback('Une pharmacie ouverte')).toBe(PHARMACY));
  it('bus', () => expect(matchFallback('Horaires du bus')).toBe(BUS));
  it('default help', () => expect(matchFallback('Bonjour')).toBe(DEFAULT_HELP));
  it('empty question gives default help', () => expect(matchFallback('')).toBe(DEFAULT_HELP));

  it('City_Name alone gives the bus answer', () => {
    expect(matchFallback('Kpalimé')).toBe(BUS);
    expect(matchFallback('je vais à lome')).toBe(BUS);
  });

  it('matches whole Words only', () => {
    expect(matchFallback('Regardez le busard')).toBe(DEFAULT_HELP);
    expect(matchFallback('Un soldeur')).toBe(DEFAULT_HELP);
  });

  it('Questions of Req 4.13, 4.14, 4.15 and Kara pharmacy', () => {
    expect(matchFallback('Quelle pharmacie est de garde à Lomé ?')).toBe(PHARMACY);
    expect(matchFallback('Combien coûte le bus pour Kara ?')).toBe(BUS);
    expect(matchFallback('Je ne peux pas venir car il pleut')).toBe(DEFAULT_HELP);
    expect(matchFallback('Quelle pharmacie est de garde à Kara ?')).toBe(PHARMACY);
  });

  it('priority: transfer > balance > pharmacy > bus', () => {
    expect(matchFallback('envoyer mon solde')).toBe(TRANSFER);
    expect(matchFallback('solde pharmacie')).toBe(BALANCE);
    expect(matchFallback('pharmacie bus Kara')).toBe(PHARMACY);
  });
});

describe('fixed answers', () => {
  const answers = [TRANSFER, BALANCE, PHARMACY, BUS, DEFAULT_HELP];

  it('are returned by matchFallback', () => {
    const got = [
      matchFallback('envoyer'),
      matchFallback('solde'),
      matchFallback('pharmacie'),
      matchFallback('bus'),
      matchFallback('xyz'),
    ];
    expect(got).toEqual(answers);
  });

  it.each(answers)('is GSM basic, French and within Body_Limit: %s', (a) => {
    for (const ch of Array.from(a)) expect(isGsmBasic(ch)).toBe(true);
    expect(`END ${a}`.length).toBeLessThanOrEqual(182);
    expect(a).toMatch(/Pour|Composez/);
    expect(a).toContain('*369#');
  });
});
