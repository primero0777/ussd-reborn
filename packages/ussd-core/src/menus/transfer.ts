import { MOCK_ACCOUNT } from '../data/accounts';
import { formatFcfa } from '../format';
import type { RespondFn } from '../respond';
import type { UssdResponse } from '../types';

const PHONE_RE = /^\d{8}$/;
const AMOUNT_RE = /^[1-9]\d*$/;

type Validation =
  | { ok: true; num: string; amount: number }
  | { ok: false; error: string };

/** Validates number, then amount format, then balance (in that order). */
function validate(num: string, rawAmount: string): Validation {
  if (!PHONE_RE.test(num)) {
    return { ok: false, error: 'Numéro invalide. Transfert annulé.' };
  }
  if (!AMOUNT_RE.test(rawAmount)) {
    return { ok: false, error: 'Montant invalide. Transfert annulé.' };
  }
  const amount = Number(rawAmount);
  if (amount > MOCK_ACCOUNT.balance) {
    return { ok: false, error: 'Solde insuffisant. Transfert annulé.' };
  }
  return { ok: true, num, amount };
}

export function transfer(segments: string[], respond: RespondFn): UssdResponse {
  if (segments.length === 1) {
    return respond('CON', 'Entrez le numéro du destinataire (8 chiffres):');
  }

  if (segments.length === 2) {
    if (!PHONE_RE.test(segments[1])) {
      return respond('END', 'Numéro invalide. Transfert annulé.');
    }
    return respond('CON', 'Entrez le montant en FCFA:');
  }

  const v = validate(segments[1], segments[2]);
  if (!v.ok) {
    return respond('END', v.error);
  }

  if (segments.length === 3) {
    return respond(
      'CON',
      `Envoyer ${formatFcfa(v.amount)} à ${v.num}?\n1. Confirmer\n2. Annuler`,
    );
  }

  if (segments[3] === '1') {
    return respond('END', `Transfert confirmé. ${formatFcfa(v.amount)} vers ${v.num}.`);
  }
  return respond('END', 'Transfert annulé.');
}
