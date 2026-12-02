import type { RespondFn } from '../respond';
import type { UssdResponse } from '../types';

/** Option 0: AI mode stub. Prompts for free text, then answers "coming soon". */
export function aiStub(segments: string[], respond: RespondFn): UssdResponse {
  if (segments.length === 1) {
    return respond('CON', 'Entrez votre demande:');
  }
  return respond('END', 'Service IA disponible prochainement.');
}
