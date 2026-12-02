import { describe, it, expect } from 'vitest';
import { handleUssd } from '../src';

describe('bus menu', () => {
  it('"3" -> CON listing both routes', () => {
    const r = handleUssd({ text: '3' });
    expect(r.type).toBe('CON');
    expect(r.body).toContain('Lomé - Kara');
    expect(r.body).toContain('Lomé - Kpalimé');
  });

  it('"3*1" -> END with Lomé - Kara departures', () => {
    const r = handleUssd({ text: '3*1' });
    expect(r.type).toBe('END');
    for (const t of ['06:00', '09:00', '14:00']) expect(r.body).toContain(t);
  });

  it('"3*2" -> END with Lomé - Kpalimé departures', () => {
    const r = handleUssd({ text: '3*2' });
    expect(r.type).toBe('END');
    for (const t of ['07:30', '11:00', '16:00']) expect(r.body).toContain(t);
  });

  it.each(['3*9', '3*', '3*abc'])('"%s" -> END Trajet invalide.', (text) => {
    const r = handleUssd({ text });
    expect(r.type).toBe('END');
    expect(r.body).toContain('Trajet invalide.');
  });

  it('"3*1*2" -> END Choix invalide.', () => {
    expect(handleUssd({ text: '3*1*2' })).toEqual({ type: 'END', body: 'Choix invalide.' });
  });
});
