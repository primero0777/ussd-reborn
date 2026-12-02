import { describe, it, expect } from 'vitest';
import { handleUssd } from '../src';
import { router } from '../src/router';

describe('router', () => {
  it('"" shows the main menu with all five options', () => {
    const r = handleUssd({ text: '' });
    expect(r.type).toBe('CON');
    for (const opt of ['1. Solde', '2. Envoyer', '3. Horaires bus', '4. Pharmacies', '0. Assistant IA']) {
      expect(r.body).toContain(opt);
    }
    expect(router('')).toEqual(r);
  });

  it('unrecognised root "5" -> END Choix invalide.', () => {
    expect(handleUssd({ text: '5' })).toEqual({ type: 'END', body: 'Choix invalide.' });
  });

  it.each([
    ['1*5', 'balance depth 1'],
    ['2*1*2*3*4', 'transfer depth 4'],
    ['0*a*b', 'ai stub depth 2'],
    ['3*1*2', 'bus depth 2'],
    ['4*1*2', 'pharmacy depth 2'],
  ])('"%s" (%s) -> END Choix invalide.', (text) => {
    expect(handleUssd({ text })).toEqual({ type: 'END', body: 'Choix invalide.' });
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'prototype-named root "%s" -> END Choix invalide. without throwing',
    (text) => {
      expect(() => handleUssd({ text })).not.toThrow();
      expect(handleUssd({ text })).toEqual({ type: 'END', body: 'Choix invalide.' });
      expect(router(text)).toEqual({ type: 'END', body: 'Choix invalide.' });
    },
  );
});
