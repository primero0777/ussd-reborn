import { describe, expect, it } from 'vitest';
import { handleUssd } from '../src';

describe('AI stub (option 0)', () => {
  it('"0" prompts for a request (CON)', () => {
    expect(handleUssd({ text: '0' })).toEqual({ type: 'CON', body: 'Entrez votre demande:' });
  });

  it.each(['0*bonjour', '0*besoin aide', '0*'])('"%s" returns the stub message (END)', (text) => {
    expect(handleUssd({ text })).toEqual({
      type: 'END',
      body: 'Service IA disponible prochainement.',
    });
  });

  it('"0*a*b" exceeds max depth and returns Choix invalide.', () => {
    expect(handleUssd({ text: '0*a*b' })).toEqual({ type: 'END', body: 'Choix invalide.' });
  });
});
