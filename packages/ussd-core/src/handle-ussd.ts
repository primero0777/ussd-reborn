import { router } from './router';
import type { UssdRequest, UssdResponse } from './types';

/**
 * Synchronous USSD engine. Never throws: any internal error
 * (including a response exceeding 182 chars) yields a generic END response.
 * Lives in its own module so async-handler.ts can import it without a cycle with index.ts.
 */
export function handleUssd(req: UssdRequest): UssdResponse {
  try {
    return router(req.text);
  } catch {
    return { type: 'END', body: 'Erreur technique. Réessayez.' };
  }
}
