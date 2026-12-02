import type { ReactNode } from 'react';

export type PhoneShellProps = {
  /** The LCD (or boot screen), rendered inside the recessed bezel. */
  screen: ReactNode;
  /** The keypad, rendered below the engraved plate. */
  keypad: ReactNode;
  /** Small controls on the phone body, next to the earpiece (the sound switch). */
  toolbar?: ReactNode;
  /** Content rendered beside the phone, outside the LCD (the help panel). */
  aside?: ReactNode;
};

/** The outer feature-phone body. All USSD behaviour lives in UssdSession. */
export function PhoneShell({ screen, keypad, toolbar, aside }: PhoneShellProps) {
  return (
    <div className="simulator">
      <div className="phone-shell">
        {/* Purely decorative parts are hidden from assistive technology. */}
        <div className="phone-shell__earpiece" aria-hidden="true" />
        {toolbar !== undefined && <div className="phone-shell__toolbar">{toolbar}</div>}
        <div className="phone-shell__bezel">{screen}</div>
        <div className="phone-shell__plate" aria-hidden="true">
          REBORN
        </div>
        {keypad}
      </div>
      {aside}
    </div>
  );
}
