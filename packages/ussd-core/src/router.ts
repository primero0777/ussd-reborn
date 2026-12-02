import { aiStub } from './menus/ai-stub';
import { balance } from './menus/balance';
import { bus } from './menus/bus';
import { pharmacy } from './menus/pharmacy';
import { transfer } from './menus/transfer';
import { respond } from './respond';
import type { RespondFn } from './respond';
import type { UssdResponse } from './types';

/** Maximum number of `*`-separated segments allowed per root choice. */
const MAX_DEPTH: Record<string, number> = {
  '': 1,
  '0': 2,
  '1': 1,
  '2': 4,
  '3': 2,
  '4': 2,
};

/** Root menu shown on first dial (text === ''). */
function mainMenu(respond: RespondFn): UssdResponse {
  return respond(
    'CON',
    ['1. Solde', '2. Envoyer', '3. Horaires bus', '4. Pharmacies', '0. Assistant IA'].join('\n'),
  );
}

export function router(text: string): UssdResponse {
  const segments = text.split('*');
  const root = segments[0];

  if (Object.hasOwn(MAX_DEPTH, root) && segments.length > MAX_DEPTH[root]) {
    return respond('END', 'Choix invalide.');
  }

  switch (root) {
    case '':
      return mainMenu(respond);
    case '1':
      return balance(segments, respond);
    case '2':
      return transfer(segments, respond);
    case '3':
      return bus(segments, respond);
    case '4':
      return pharmacy(segments, respond);
    case '0':
      return aiStub(segments, respond);
    default:
      return respond('END', 'Choix invalide.');
  }
}
