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
    case '1': // balance
    case '2': // transfer
    case '3': // bus
    case '4': // pharmacy
    case '0': // aiStub
      // TODO(tâches 9-13): brancher le gestionnaire
      return respond('END', 'Choix invalide.');
    default:
      return respond('END', 'Choix invalide.');
  }
}
