export type Pharmacy = {
  name: string;
  address: string;
};

export type CityPharmacies = {
  id: string;
  city: string;
  pharmacies: Pharmacy[];
};

export const PHARMACIES: CityPharmacies[] = [
  {
    id: '1',
    city: 'Lomé',
    pharmacies: [{ name: 'Pharmacie du Port', address: 'Bd du Mono' }],
  },
  {
    id: '2',
    city: 'Kara',
    pharmacies: [{ name: 'Pharmacie Centrale', address: 'Av. Tchamba' }],
  },
  {
    id: '3',
    city: 'Kpalimé',
    pharmacies: [{ name: 'Pharmacie de la Paix', address: 'Rue du Marché' }],
  },
];
