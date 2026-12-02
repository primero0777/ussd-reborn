import type { ReactNode } from 'react';

export type PhoneShellProps = {
  /** The phone's content (LCD and keypad), rendered inside the bezel. */
  children: ReactNode;
  /** Content rendered beside the phone, outside the LCD (the help panel). */
  aside?: ReactNode;
};

/** The outer feature-phone body. All USSD behaviour lives in UssdSession. */
export function PhoneShell({ children, aside }: PhoneShellProps) {
  return (
    <div className="simulator">
      <div className="phone-shell">
        <div className="phone-shell__bezel">{children}</div>
      </div>
      {aside}
    </div>
  );
}
