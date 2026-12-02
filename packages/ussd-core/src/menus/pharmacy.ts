import { PHARMACIES } from '../data/pharmacies';
import type { RespondFn } from '../respond';
import type { UssdResponse } from '../types';

export function pharmacy(segments: string[], respond: RespondFn): UssdResponse {
  if (segments.length === 1) {
    const lines = PHARMACIES.map((c) => `${c.id}. ${c.city}`);
    return respond('CON', ['Pharmacies de garde:', ...lines].join('\n'));
  }

  const city = PHARMACIES.find((c) => c.id === segments[1]);
  if (!city) {
    return respond('END', 'Ville invalide.');
  }
  const lines = city.pharmacies.map((p) => `${city.city}: ${p.name}, ${p.address}`);
  return respond('END', lines.join('\n'));
}
