import { BUS_ROUTES } from '../data/bus-schedules';
import type { RespondFn } from '../respond';
import type { UssdResponse } from '../types';

export function bus(segments: string[], respond: RespondFn): UssdResponse {
  if (segments.length === 1) {
    const lines = BUS_ROUTES.map((r) => `${r.id}. ${r.label}`);
    return respond('CON', ['Horaires bus:', ...lines].join('\n'));
  }

  const route = BUS_ROUTES.find((r) => r.id === segments[1]);
  if (!route) {
    return respond('END', 'Trajet invalide.');
  }
  return respond('END', `${route.label}: ${route.departures.join(', ')}`);
}
