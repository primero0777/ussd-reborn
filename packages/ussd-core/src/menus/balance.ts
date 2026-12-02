import { MOCK_ACCOUNT } from '../data/accounts';
import { formatFcfa } from '../format';
import type { RespondFn } from '../respond';
import type { UssdResponse } from '../types';

/** Option 1: shows the mock account balance. */
export function balance(_segments: string[], respond: RespondFn): UssdResponse {
  return respond('END', `Votre solde: ${formatFcfa(MOCK_ACCOUNT.balance)}.`);
}
