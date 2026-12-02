export type BusRoute = {
  id: string;
  label: string;
  departures: string[];
};

export const BUS_ROUTES: BusRoute[] = [
  { id: '1', label: 'Lomé - Kara', departures: ['06:00', '09:00', '14:00'] },
  { id: '2', label: 'Lomé - Kpalimé', departures: ['07:30', '11:00', '16:00'] },
];
