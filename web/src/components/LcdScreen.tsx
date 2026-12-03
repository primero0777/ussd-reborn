import { useEffect, useState } from 'react';
import { wrap } from '../lib/wrap';
import type { T9Mode } from '../t9';

export const LCD_COLUMNS = 20;
export const LCD_LINES = 10;

/** Status bar text. GSM 03.38 basic-alphabet characters only. */
export const STATUS_OPERATOR = 'TG-NET';
export const STATUS_TIME = '12:00';

const SIGNAL_BARS = 4;
const DOTS_STEP_MS = 400;
const MAX_DOTS = 3;

export type LcdScreenProps = {
  /** Response body without the `CON `/`END ` prefix. */
  body: string;
  /** Dial buffer or reply buffer, shown on the extra line below the body. */
  input?: string;
  /** Dimmed hint shown in place of the body when there is no body. */
  hint?: string;
  /** While true, the trailing dots of `body` scroll like on a real handset. */
  loading?: boolean;
  /** bc / Abc while text is typed with the keypad; null otherwise. */
  inputMode?: T9Mode | null;
};

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 1, 2, 3, 1, 2, 3... Static at MAX_DOTS when the user asks for reduced motion. */
function useScrollingDots(active: boolean): number {
  const [count, setCount] = useState(MAX_DOTS);
  useEffect(() => {
    if (!active || prefersReducedMotion()) {
      setCount(MAX_DOTS);
      return;
    }
    setCount(1);
    const id = setInterval(() => setCount((n) => (n % MAX_DOTS) + 1), DOTS_STEP_MS);
    return () => clearInterval(id);
  }, [active]);
  return count;
}

export function LcdScreen({ body, input = '', hint = '', loading = false, inputMode = null }: LcdScreenProps) {
  const dots = useScrollingDots(loading);
  const showHint = body === '' && hint !== '';
  // Loading: the text without its trailing dots, plus an animated, screen-reader-hidden dot run.
  const text = loading ? body.replace(/\.+$/, '') : body;
  const lines = wrap(text, LCD_COLUMNS).slice(0, LCD_LINES);
  // Keep the end of a long entry in view: the cursor takes the last column.
  const shownInput = input.length > LCD_COLUMNS - 1 ? input.slice(-(LCD_COLUMNS - 1)) : input;
  const lastIndex = lines.length - 1;
  return (
    // The LCD content is French; the page around it is English.
    <div className="lcd-screen" lang="fr">
      <div className="lcd-screen__status">
        <span className="lcd-screen__left">
          {/* Signal bars are drawn with CSS boxes, not glyphs. */}
          <span className="lcd-screen__signal" role="img" aria-label="Signal">
            {Array.from({ length: SIGNAL_BARS }, (_, i) => (
              <span key={i} className={`lcd-screen__bar lcd-screen__bar--${i + 1}`} />
            ))}
          </span>
          {inputMode !== null && <span className="lcd-screen__mode">{inputMode}</span>}
        </span>
        <span className="lcd-screen__operator">{STATUS_OPERATOR}</span>
        <span className="lcd-screen__time">{STATUS_TIME}</span>
      </div>
      <div className="lcd-screen__body" aria-live="polite" aria-atomic="true">
        {showHint && <div className="lcd-screen__line lcd-screen__hint">{hint}</div>}
        {!showHint &&
          lines.map((line, i) => (
            <div key={i} className="lcd-screen__line">
              {line}
              {loading && i === lastIndex && (
                <span aria-hidden="true">{'.'.repeat(dots)}</span>
              )}
            </div>
          ))}
      </div>
      <div className="lcd-screen__input">
        {shownInput}
        <span className="lcd-screen__cursor" aria-hidden="true" />
      </div>
    </div>
  );
}
