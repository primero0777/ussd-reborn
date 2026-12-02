import { wrap } from '../lib/wrap';

export const LCD_COLUMNS = 20;
export const LCD_LINES = 10;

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
