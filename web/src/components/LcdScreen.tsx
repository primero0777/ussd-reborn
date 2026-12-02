import { wrap } from '../lib/wrap';

export const LCD_COLUMNS = 20;
export const LCD_LINES = 10;

/** Status bar text. GSM 03.38 basic-alphabet characters only. */
export const STATUS_OPERATOR = 'TG-NET';
export const STATUS_TIME = '12:00';
const SIGNAL_BARS = 4;

export type LcdScreenProps = {
  /** Response body without the `CON `/`END ` prefix. */
  body: string;
  /** Dial buffer or reply buffer, shown on the extra line below the body. */
  input?: string;
};

export function LcdScreen({ body, input = '' }: LcdScreenProps) {
  const lines = wrap(body, LCD_COLUMNS).slice(0, LCD_LINES);

  return (
    <div className="lcd-screen">
      <div className="lcd-screen__status">
        {/* Signal bars are drawn with CSS boxes, not glyphs. */}
        <span className="lcd-screen__signal" aria-label="Signal">
          {Array.from({ length: SIGNAL_BARS }, (_, i) => (
            <span key={i} className={`lcd-screen__bar lcd-screen__bar--${i + 1}`} />
          ))}
        </span>
        <span className="lcd-screen__operator">{STATUS_OPERATOR}</span>
        <span className="lcd-screen__time">{STATUS_TIME}</span>
      </div>
      <div className="lcd-screen__body">
        {lines.map((line, i) => (
          <div key={i} className="lcd-screen__line">
            {line}
          </div>
        ))}
      </div>
      <div className="lcd-screen__input">
        {input}
        <span className="lcd-screen__cursor" aria-hidden="true" />
      </div>
    </div>
  );
}
