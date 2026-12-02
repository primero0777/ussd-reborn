import { describe, test, expect } from 'vitest';
import { handleUssd } from '../src';
import { MOCK_ACCOUNT } from '../src/data/accounts';
import { formatFcfa } from '../src/format';

describe('balance (option 1)', () => {
  test('"1" returns END with the formatted mock balance', () => {
    const r = handleUssd({ text: '1' });
    expect(r.type).toBe('END');
    expect(r.body).toContain(formatFcfa(MOCK_ACCOUNT.balance));
    expect(r.body).toContain('25 000 FCFA');
    expect(r.body).toContain('Votre solde');
  });

  test('"1*x" is rejected by the router segment guard', () => {
    expect(handleUssd({ text: '1*x' })).toEqual({ type: 'END', body: 'Choix invalide.' });
  });
});
