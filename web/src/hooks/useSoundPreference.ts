import { useCallback, useRef, useState } from 'react';

export const SOUND_STORAGE_KEY = 'ussd-reborn:sound';

/** Off unless the stored value is exactly "on". Storage may be blocked (private mode, policy). */
export function readSoundPreference(): boolean {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function writeSoundPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Not persisted; the choice still applies for this page load.
  }
}

/**
 * Key-tone preference: off by default, remembered across visits.
 * `soundRef` always holds the latest value, for listeners attached once.
 */
export function useSoundPreference() {
  const [soundOn, setSoundOn] = useState(readSoundPreference);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  /** Flips the preference and returns the new value. */
  const toggleSound = useCallback(() => {
    const next = !soundRef.current;
    soundRef.current = next;
    writeSoundPreference(next);
    setSoundOn(next);
    return next;
  }, []);

  return { soundOn, soundRef, toggleSound };
}
