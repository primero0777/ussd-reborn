import { router } from './router';
import type { UssdRequest, UssdResponse } from './types';

export type { UssdRequest, UssdResponse } from './types';

/**
 * Public entry point of the USSD engine. Never throws: any internal error
 * (including a response exceeding 182 chars) yields a generic END response.
 */
export function handleUssd(req: UssdRequest): UssdResponse {
  try {
    return router(req.text);
  } catch {
    return { type: 'END', body: 'Erreur technique. Réessayez.' };
  }
}
