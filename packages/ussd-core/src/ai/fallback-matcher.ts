// Keyword fallback for AI mode. Pure, deterministic, GSM basic characters only.
// Answers follow the language of the question: French by default, English when the
// question is clearly English.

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
  // English
  'send',
  'sending',
  'transfer',
  'transfers',
  'money',
]);

export const BALANCE_WORDS = new Set([
  'solde',
  'soldes',
  'compte',
  'comptes',
  // English
  'balance',
  'balances',
]);

export const PHARMACY_WORDS = new Set([
  'pharmacie',
  'pharmacies',
  'garde',
  'gardes',
  'medicament',
  'medicaments',
  // English
  'pharmacy',
  'medicine',
  'medicines',
]);

export const BUS_WORDS = new Set([
  'bus',
  'horaire',
  'horaires',
  // English
  'schedule',
  'schedules',
]);

const CITY_WORDS = new Set(['lome', 'kara', 'kpalime']);

/** Words that only exist in English: the intent keywords above, plus common function words. */
const ENGLISH_WORDS = new Set([
  'send',
  'sending',
  'transfer',
  'transfers',
  'money',
  'balance',
  'balances',
  'pharmacy',
  'medicine',
  'medicines',
  'schedule',
  'schedules',
  'timetable',
  'the',
  'is',
  'are',
  'to',
  'my',
  'i',
  'how',
  'what',
  'where',
  'when',
  'which',
  'do',
  'does',
  'can',
  'in',
  'at',
  'of',
  'for',
  'and',
  'you',
  'your',
  'duty',
  'open',
  'time',
  'times',
  'from',
  'please',
  'want',
  'need',
  'much',
  'cost',
  'price',
  'hello',
]);

/** Function words that only exist in French; the French intent keywords count too. */
const FRENCH_WORDS = new Set([
  'le',
  'la',
  'les',
  'de',
  'du',
  'des',
  'un',
  'une',
  'est',
  'quel',
  'quelle',
  'quels',
  'quelles',
  'pour',
  'mon',
  'ma',
  'mes',
  'je',
  'vous',
  'et',
  'ou',
  'combien',
  'bonjour',
  'salut',
  'merci',
  'svp',
  'il',
  'elle',
  'pas',
  'que',
  'qui',
  'dans',
  'sur',
  'au',
  'aux',
  'avec',
  'veux',
  'voudrais',
  'cherche',
]);

const FRENCH_KEYWORDS = [
  'envoyer', 'envoie', 'envoi', 'envois', 'transfert', 'transferts', 'transferer', 'virement',
  'virements', 'solde', 'soldes', 'compte', 'comptes', 'pharmacie', 'pharmacies', 'garde',
  'gardes', 'medicament', 'medicaments', 'horaire', 'horaires',
];

const FRENCH_ALL: ReadonlySet<string> = new Set([...FRENCH_WORDS, ...FRENCH_KEYWORDS]);

type Answers = {
  transfer: string;
  balance: string;
  pharmacy: string;
  bus: string;
  help: string;
};

const FRENCH: Answers = {
  transfer: "Pour envoyer de l'argent, composez *369# puis 2.",
  balance: 'Pour consulter votre solde, composez *369# puis 1.',
  pharmacy: 'Pour voir les pharmacies de garde, composez *369# puis 4.',
  bus: 'Pour voir les horaires de bus, composez *369# puis 3.',
  help: 'Composez *369# : 1 Solde, 2 Transfert, 3 Horaires bus, 4 Pharmacies.',
};

// The USSD menus themselves are French, so the answers name the menu entry to look for.
const ENGLISH: Answers = {
  transfer: 'To send money, dial *369# then 2 (Transfert).',
  balance: 'To check your balance, dial *369# then 1 (Solde).',
  pharmacy: 'For on-duty pharmacies, dial *369# then 4 (Pharmacies).',
  bus: 'For bus times, dial *369# then 3 (Horaires bus).',
  help: 'Dial *369#: 1 Solde (balance), 2 Transfert (send money), 3 Horaires bus (bus times), 4 Pharmacies.',
};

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

/** English only when it clearly wins; ties, shared words (bus, city names) and gibberish stay French. */
function isEnglish(words: readonly string[]): boolean {
  const english = words.filter((w) => ENGLISH_WORDS.has(w)).length;
  const french = words.filter((w) => FRENCH_ALL.has(w)).length;
  return english > french;
}

export function matchFallback(question: string): string {
  const words = tokenize(question);
  const answers = isEnglish(words) ? ENGLISH : FRENCH;
  if (hasAny(words, TRANSFER_WORDS)) return answers.transfer;
  if (hasAny(words, BALANCE_WORDS)) return answers.balance;
  if (hasAny(words, PHARMACY_WORDS)) return answers.pharmacy;
  if (hasAny(words, BUS_WORDS) || hasAny(words, CITY_WORDS)) return answers.bus;
  return answers.help;
}
