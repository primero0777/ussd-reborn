import { useState } from 'react';

export type KeyToken = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '*' | '#';

export type KeypadProps = {
  onKey: (token: KeyToken) => void;
  onCall: () => void;
  onEnd: () => void;
  /** Key held down on the PC keyboard; rendered with the same pressed state as a pointer press. */
  externalPressed?: KeyId | null;
};

export type KeyId = KeyToken | 'call' | 'end';

const DIGIT_KEYS: readonly KeyToken[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

/** Classic ITU E.161 letter groups printed under the digits. */
const LETTERS: Partial<Record<KeyToken, string>> = {
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
};

/** Spoken names for the keys whose symbol a screen reader would read badly. */
const KEY_LABELS: Partial<Record<KeyToken, string>> = { '*': 'Star', '#': 'Hash' };

/** Hand-drawn generic handset. `hangUp` lays it flat, as on an end-call key. */
function HandsetIcon({ hangUp = false }: { hangUp?: boolean }) {
  return (
    <svg
      className="keypad__icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        transform={hangUp ? 'rotate(135 12 12)' : undefined}
        d="M5.2 2.6C3.9 2.6 2.8 3.7 2.8 5c0 8.9 7.3 16.4 16.4 16.4 1.3 0 2.4-1.1 2.4-2.4v-2.7c0-.6-.4-1.1-1-1.3l-3.5-.9c-.5-.1-1 0-1.3.4l-1.5 1.6c-2.4-1.1-4.7-3.4-5.8-5.8l1.6-1.5c.4-.4.5-.8.4-1.3l-.9-3.5c-.2-.6-.7-1-1.3-1H5.2z"
      />
    </svg>
  );
}

export function Keypad({ onKey, onCall, onEnd, externalPressed = null }: KeypadProps) {
  const [pressed, setPressed] = useState<KeyId | null>(null);

  const press = (id: KeyId) => () => setPressed(id);
  const release = () => setPressed(null);

  const handlers = (id: KeyId, action: () => void) => ({
    onPointerDown: press(id),
    onPointerUp: release,
    onPointerLeave: release,
    onPointerCancel: release,
    onClick: action,
  });

  const cls = (id: KeyId, extra?: string) =>
    ['keypad__key', extra, pressed === id || externalPressed === id ? 'keypad__key--pressed' : null]
      .filter(Boolean)
      .join(' ');

  return (
    <div className="keypad">
      <button
        type="button"
        className={cls('call', 'keypad__key--call')}
        aria-label="Call"
        data-key="call"
        {...handlers('call', onCall)}
      >
        <HandsetIcon />
        <span className="keypad__word">Call</span>
      </button>
      <button
        type="button"
        className={cls('end', 'keypad__key--end')}
        aria-label="End call"
        data-key="end"
        {...handlers('end', onEnd)}
      >
        <HandsetIcon hangUp />
        <span className="keypad__word">End</span>
      </button>
      {DIGIT_KEYS.map((token) => (
        <button
          key={token}
          type="button"
          className={cls(token)}
          aria-label={KEY_LABELS[token] ?? token}
          data-key={token}
          {...handlers(token, () => onKey(token))}
        >
          <span className="keypad__digit" aria-hidden="true">
            {token}
          </span>
          <span className="keypad__letters" aria-hidden="true">
            {token === '0' ? <span className="keypad__space" /> : LETTERS[token]}
          </span>
        </button>
      ))}
    </div>
  );
}
