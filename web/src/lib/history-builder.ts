/**
 * Builds the `text` field of a gateway request from the ordered user replies.
 * Pure: no DOM, no network dependency.
 */
export function historyBuilder(replies: readonly string[]): string {
  return replies.join('*');
}
