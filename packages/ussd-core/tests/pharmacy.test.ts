import { describe, it, expect } from 'vitest';
import { handleUssd } from '../src';

describe('pharmacy menu', () => {
  it('"4" -> CON listing the three cities', () => {
    const r = handleUssd({ text: '4' });
    expect(r.type).toBe('CON');
    for (const city of ['Lomé', 'Kara', 'Kpalimé']) expect(r.body).toContain(city);
  });

  it.each([
    ['4*1', 'Pharmacie du Port', 'Bd du Mono'],
    ['4*2', 'Pharmacie Centrale', 'Av. Tchamba'],
    ['4*3', 'Pharmacie de la Paix', 'Rue du Marché'],
  ])('"%s" -> END with pharmacy name and address', (text, name, address) => {
    const r = handleUssd({ text });
    expect(r.type).toBe('END');
    expect(r.body).toContain(name);
    expect(r.body).toContain(address);
  });

  it.each(['4*9', '4*', '4*abc'])('"%s" -> END Ville invalide.', (text) => {
    const r = handleUssd({ text });
    expect(r.type).toBe('END');
    expect(r.body).toContain('Ville invalide.');
  });

  it('"4*1*2" -> END Choix invalide.', () => {
    expect(handleUssd({ text: '4*1*2' })).toEqual({ type: 'END', body: 'Choix invalide.' });
  });
});
