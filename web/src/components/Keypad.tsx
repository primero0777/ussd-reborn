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
        aria-label="Appel"
        data-key="call"
        {...handlers('call', onCall)}
      >
        Call
      </button>
      <button
        type="button"
        className={cls('end', 'keypad__key--end')}
        aria-label="Fin"
        data-key="end"
        {...handlers('end', onEnd)}
      >
        End
      </button>
      {DIGIT_KEYS.map((token) => (
        <button
          key={token}
          type="button"
          className={cls(token)}
          data-key={token}
          {...handlers(token, () => onKey(token))}
        >
          {token}
        </button>
      ))}
    </div>
  );
}
