/**
 * Formats an integer amount as a French-style FCFA string.
 * Uses ASCII space (U+0020) as thousands separator (GSM 7-bit safe).
 * Does NOT use Intl.NumberFormat (no runtime locale dependency).
 *
 * formatFcfa(25000) -> "25 000 FCFA"
 * formatFcfa(1000)  -> "1 000 FCFA"
 * formatFcfa(500)   -> "500 FCFA"
 * formatFcfa(0)     -> "0 FCFA"
 */
export function formatFcfa(amount: number): string {
  const intStr = Math.trunc(amount).toString();
  return `${intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
}
