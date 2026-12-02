export type SoundToggleProps = {
  soundOn: boolean;
  onToggle: () => void;
};

/** Hand-drawn speaker; waves when on, a cross when off. */
function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z" />
      {on ? (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"
        />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          d="M16 9.5l5 5M21 9.5l-5 5"
        />
      )}
    </svg>
  );
}

/** Key-tone switch on the phone body. Muted by default. */
export function SoundToggle({ soundOn, onToggle }: SoundToggleProps) {
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={soundOn}
      aria-label="Key tones"
      title={soundOn ? 'Key tones on' : 'Key tones off'}
      onClick={onToggle}
    >
      <SpeakerIcon on={soundOn} />
      <span className="sound-toggle__state">{soundOn ? 'ON' : 'OFF'}</span>
    </button>
  );
}
