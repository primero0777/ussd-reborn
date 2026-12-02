// Keyword fallback for AI mode. Pure, deterministic, GSM basic characters only.

export const TRANSFER_WORDS = new Set([
  'envoyer',
  'envoie',
  'envoi',
  'envois',
  'transfert',
  'transferts',
  'transferer',
  'virement',
  'virements',
]);
export const BALANCE_WORDS = new Set(['solde', 'soldes', 'compte', 'comptes']);
export const PHARMACY_WORDS = new Set([
  'pharmacie',
  'pharmacies',
  'garde',
  'gardes',
  'medicament',
  'medicaments',
]);
export const BUS_WORDS = new Set(['bus', 'horaire', 'horaires']);
const CITY_WORDS = new Set(['lome', 'kara', 'kpalime']);

const TRANSFER_ANSWER = "Pour envoyer de l'argent, composez *369# puis 2.";
const BALANCE_ANSWER = 'Pour consulter votre solde, composez *369# puis 1.';
const PHARMACY_ANSWER = 'Pour voir les pharmacies de garde, composez *369# puis 4.';
const BUS_ANSWER = 'Pour voir les horaires de bus, composez *369# puis 3.';
const DEFAULT_ANSWER =
  'Composez *369# : 1 Solde, 2 Transfert, 3 Horaires bus, 4 Pharmacies.';

function tokenize(question: string): string[] {
  const folded = question
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return folded.match(/[a-z0-9]+/g) ?? [];
}

function hasAny(words: readonly string[], set: ReadonlySet<string>): boolean {
  return words.some((w) => set.has(w));
}

export function matchFallback(question: string): string {
  const words = tokenize(question);
  if (hasAny(words, TRANSFER_WORDS)) return TRANSFER_ANSWER;
  if (hasAny(words, BALANCE_WORDS)) return BALANCE_ANSWER;
  if (hasAny(words, PHARMACY_WORDS)) return PHARMACY_ANSWER;
  if (hasAny(words, BUS_WORDS) || hasAny(words, CITY_WORDS)) return BUS_ANSWER;
  return DEFAULT_ANSWER;
}
