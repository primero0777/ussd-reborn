import type { KeyToken } from './components/Keypad';

/**
 * Multi-tap text entry, as on an old phone. Pure: no timers, no DOM. The caller
 * passes the time of each press, so the same taps always give the same text.
 *
 * The letter being typed is already in `text`; pressing the same key again within
 * T9_TIMEOUT_MS replaces it with the next letter of that key. Any other key, or
 * waiting T9_TIMEOUT_MS, validates it (there is nothing to flush: a stale `pending`
 * simply stops matching).
 */

/** Presses of the same key closer than this (ms) cycle through its letters. */
export const T9_TIMEOUT_MS = 800;

/** Characters of each key, in cycling order. GSM 03.38 basic characters only. */
export const T9_CYCLES: Readonly<Partial<Record<KeyToken, readonly string[]>>> = {
  '1': ['.', ',', '?', '!', "'", '-', '1'],
  '2': ['a', 'b', 'c', 'à'],
  '3': ['d', 'e', 'f', 'é', 'è'],
  '4': ['g', 'h', 'i'],
  '5': ['j', 'k', 'l'],
  '6': ['m', 'n', 'o'],
  '7': ['p', 'q', 'r', 's'],
  '8': ['t', 'u', 'v', 'ù'],
  '9': ['w', 'x', 'y', 'z'],
  '0': [' ', '0'],
};

/** `abc`: lower case. `Abc`: the next letter is a capital, then the mode goes back to `abc`. */
export type T9Mode = 'abc' | 'Abc';

export type T9Pending = {
  key: KeyToken;
  /** Position in the key's cycle of the letter currently shown. */
  index: number;
  /** Time of the last press of this key, in ms. */
  at: number;
  upper: boolean;
};

export type T9State = {
  /** The whole text, including the letter still being typed. */
  text: string;
  mode: T9Mode;
  pending: T9Pending | null;
};

/** What is kept next to the text: the part of the state the text itself does not hold. */
export type T9Meta = Pick<T9State, 'mode' | 'pending'>;

export const T9_INITIAL_META: T9Meta = { mode: 'Abc', pending: null };

export const T9_INITIAL: T9State = { text: '', ...T9_INITIAL_META };

/** Every character the keypad can produce. */
export const T9_CHARSET =
  "abcdefghijklmnopqrstuvwxyzàéèù ABCDEFGHIJKLMNOPQRSTUVWXYZÉ.,?!'-01";

const hasLetters = (key: KeyToken): boolean => key >= '2' && key <= '9';

/** Capital of `ch` when it is a GSM basic character (É yes, À È Ù no: they stay lower case). */
function withCase(ch: string, upper: boolean): string {
  if (!upper) return ch;
  const capital = ch.toUpperCase();
  return /^[A-ZÉ]$/.test(capital) ? capital : ch;
}

/** Removes the last character. An empty text starts again in `Abc`, like a new message. */
function erase(state: T9State): T9State {
  const text = [...state.text].slice(0, -1).join('');
  return { text, mode: text === '' ? 'Abc' : state.mode, pending: null };
}

/** Applies one press of `key` at time `now` (ms). `*` erases, `#` switches `abc` / `Abc`. */
export function t9Press(state: T9State, key: KeyToken, now: number): T9State {
  if (key === '*') return erase(state);
  if (key === '#') {
    return { text: state.text, mode: state.mode === 'Abc' ? 'abc' : 'Abc', pending: null };
  }
  const cycle = T9_CYCLES[key];
  if (cycle === undefined) return state;

  const p = state.pending;
  if (p !== null && p.key === key && now - p.at < T9_TIMEOUT_MS) {
    // Same key again, quickly: swap the letter just typed for the next one.
    const index = (p.index + 1) % cycle.length;
    const head = [...state.text].slice(0, -1).join('');
    return {
      text: head + withCase(cycle[index]!, p.upper),
      mode: state.mode,
      pending: { ...p, index, at: now },
    };
  }

  // New character. A pending `Abc` capital is used up by the first letter typed.
  const upper = state.mode === 'Abc' && hasLetters(key);
  return {
    text: state.text + withCase(cycle[0]!, upper),
    mode: upper ? 'abc' : state.mode,
    pending: { key, index: 0, at: now, upper },
  };
}

/** One press, as a key and the time it happened. */
export type T9Tap = { key: KeyToken; at: number };

/** Plays a list of taps from an empty text and returns the final state. */
export function t9Decode(taps: readonly T9Tap[], start: T9State = T9_INITIAL): T9State {
  return taps.reduce((s, tap) => t9Press(s, tap.key, tap.at), start);
}

const TAP_GAP_MS = 100;

type Slot = { key: KeyToken; index: number };

function findSlot(base: string): Slot | null {
  for (const [key, cycle] of Object.entries(T9_CYCLES)) {
    const index = cycle!.indexOf(base);
    if (index !== -1) return { key: key as KeyToken, index };
  }
  return null;
}

/**
 * The taps that type `text` from an empty text, with the pauses a person would
 * need: a full T9_TIMEOUT_MS only where the next character is on the same key as
 * the previous one (or always, with `alwaysPause`). Throws for characters that
 * are not on the keypad (see T9_CHARSET).
 */
export function t9Encode(text: string, options: { alwaysPause?: boolean } = {}): T9Tap[] {
  const taps: T9Tap[] = [];
  let mode: T9Mode = 'Abc';
  let clock = 0;
  const last: { key: KeyToken | null } = { key: null };

  const tap = (key: KeyToken, gap: number) => {
    clock += gap;
    taps.push({ key, at: clock });
    last.key = key;
  };

  for (const ch of text) {
    const lower = ch.toLowerCase();
    const isUpper = ch !== lower;
    const slot = findSlot(isUpper ? lower : ch);
    if (slot === null || (isUpper && !hasLetters(slot.key))) {
      throw new RangeError(`Character not on the keypad: ${JSON.stringify(ch)}`);
    }
    const wantsCapital = isUpper && /^[A-ZÉ]$/.test(ch);
    if (isUpper && !wantsCapital) throw new RangeError(`Not a GSM capital: ${ch}`);

    // The capital is written with a `#` when the mode does not already match.
    if (hasLetters(slot.key) && wantsCapital !== (mode === 'Abc')) {
      tap('#', TAP_GAP_MS);
      mode = mode === 'Abc' ? 'abc' : 'Abc';
    }
    if (hasLetters(slot.key) && mode === 'Abc') mode = 'abc';

    const first = last.key === slot.key || options.alwaysPause === true ? T9_TIMEOUT_MS : TAP_GAP_MS;
    for (let i = 0; i <= slot.index; i++) tap(slot.key, i === 0 ? first : TAP_GAP_MS);
  }
  return taps;
}
