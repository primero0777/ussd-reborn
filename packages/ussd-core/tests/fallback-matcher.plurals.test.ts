import { describe, expect, it } from 'vitest';
import {
  BALANCE_WORDS,
  BUS_WORDS,
  PHARMACY_WORDS,
  TRANSFER_WORDS,
  matchFallback,
} from '../src/ai/fallback-matcher';

const TRANSFER = "Pour envoyer de l'argent, composez *369# puis 2.";
const BALANCE = matchFallback('solde');
const BUS = matchFallback('bus');
const PHARMACY = matchFallback('pharmacie');

describe('fallback matcher: keyword answers (Req 4.1-4.4)', () => {
  it('intent answers point to the right menu option', () => {
    expect(TRANSFER).toBe(matchFallback('envoyer'));
    expect(BALANCE).toContain('*369# puis 1');
    expect(BUS).toContain('*369# puis 3');
    expect(PHARMACY).toContain('*369# puis 4');
  });

  const cases: Array<[string, string]> = [
    ...[
      'envoyer', 'envoie', 'envoi', 'envois', 'transfert', 'transferts',
      'transférer', 'virement', 'virements',
    ].map((k): [string, string] => [k, TRANSFER]),
    ...['solde', 'soldes', 'compte', 'comptes'].map((k): [string, string] => [k, BALANCE]),
    ...['bus', 'horaire', 'horaires'].map((k): [string, string] => [k, BUS]),
    ...[
      'pharmacie', 'pharmacies', 'garde', 'gardes', 'médicament', 'medicament',
      'médicaments', 'medicaments',
    ].map((k): [string, string] => [k, PHARMACY]),
  ];

  it.each(cases)('"%s" returns its intent answer', (keyword, answer) => {
    expect(matchFallback(keyword)).toBe(answer);
    expect(matchFallback(`Les ${keyword.toUpperCase()} svp`)).toBe(answer);
  });
});

describe('fallback matcher: plural questions (Req 4.17-4.19)', () => {
  it('4.17 horaires des bus returns bus answer', () => {
    expect(matchFallback('Quels sont les horaires des bus ?')).toBe(BUS);
  });
  it('4.18 Mes virements returns transfer answer', () => {
    expect(matchFallback('Mes virements')).toBe(TRANSFER);
  });
  it('4.19 balance has priority over pharmacy', () => {
    expect(matchFallback('Mes comptes et les pharmacies de garde')).toBe(BALANCE);
  });
});

describe('fallback matcher: unlisted forms (Req 4.16)', () => {
  it('"Les transfertss" returns default help', () => {
    const help = matchFallback('Les transfertss');
    expect(help).toBe(matchFallback('xyz'));
    expect(help).toContain('*369#');
    expect(help).not.toBe(TRANSFER);
  });
});

describe('fallback matcher: keyword sets are disjoint (Req 4.20)', () => {
  const sets = {
    transfer: TRANSFER_WORDS,
    balance: BALANCE_WORDS,
    pharmacy: PHARMACY_WORDS,
    bus: BUS_WORDS,
  };
  const names = Object.keys(sets) as Array<keyof typeof sets>;
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = names[i]!;
      const b = names[j]!;
      it(`${a} and ${b} share no word`, () => {
        const common = [...sets[a]].filter((w) => sets[b].has(w));
        expect(common).toEqual([]);
      });
    }
  }
});
