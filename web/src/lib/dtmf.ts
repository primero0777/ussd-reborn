import type { KeyToken } from '../components/Keypad';

/** Standard DTMF (ITU-T Q.23) row and column frequencies, in Hz. */
const ROWS = [697, 770, 852, 941] as const;
const COLUMNS = [1209, 1336, 1477] as const;

const LAYOUT: readonly (readonly KeyToken[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

export const DTMF_DURATION_S = 0.12;
/** Per-oscillator level; two summed sines stay well below clipping. */
const LEVEL = 0.15;
const RAMP_S = 0.005;

/** The two frequencies (low group, high group) of a key. */
export function dtmfFrequencies(token: KeyToken): readonly [number, number] {
  for (let r = 0; r < LAYOUT.length; r++) {
    const c = LAYOUT[r]!.indexOf(token);
    if (c !== -1) return [ROWS[r]!, COLUMNS[c]!];
  }
  throw new Error(`No DTMF tone for key ${token}`);
}

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (context !== null) return context;
  const Ctor: AudioContextCtor | undefined =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext);
  if (Ctor === undefined) return null;
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
  return context;
}

/** Creates the audio context during a user gesture, as browsers require. Safe to call repeatedly. */
export function unlockAudio(): void {
  const ctx = getContext();
  if (ctx !== null && ctx.state === 'suspended') void ctx.resume().catch(() => {});
}

/** Plays the 120 ms dual-tone for a key. Never throws; silent when Web Audio is unavailable. */
export function playDtmf(token: KeyToken): void {
  try {
    const ctx = getContext();
    if (ctx === null) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const start = ctx.currentTime;
    const end = start + DTMF_DURATION_S;
    const gain = ctx.createGain();
    // Short ramps avoid the click of an abrupt start and stop.
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(LEVEL, start + RAMP_S);
    gain.gain.setValueAtTime(LEVEL, end - RAMP_S);
    gain.gain.linearRampToValueAtTime(0, end);
    gain.connect(ctx.destination);
    for (const frequency of dtmfFrequencies(token)) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      osc.connect(gain);
      osc.start(start);
      osc.stop(end);
    }
  } catch {
    // Audio is a nicety: never let it break a key press.
  }
}
