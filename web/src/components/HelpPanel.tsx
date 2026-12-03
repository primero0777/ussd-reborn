import { DEMO_SCRIPTS, type DemoScript } from '../lib/demo-scripts';

export type HelpPanelProps = {
  onRun: (script: DemoScript) => void;
};

/** English help panel with one-click demos. Rendered outside the LCD. */
export function HelpPanel({ onRun }: HelpPanelProps) {
  return (
    <aside className="help-panel" aria-label="Help">
      <h2 className="help-panel__title">How to use</h2>
      <p className="help-panel__text">
        Type <code>*369#</code> on the keypad (or your keyboard), then press Call or Enter.
      </p>
      <p className="help-panel__text">
        In AI mode, type with the keypad like an old phone (press 2 twice = b). <code>*</code> erases, <code>#</code> switches abc/Abc.
      </p>
      <p className="help-panel__note">USSD menus are in French, as used daily in Togo</p>
      <h3 className="help-panel__subtitle">Quick demos</h3>
      <div className="help-panel__demos">
        {DEMO_SCRIPTS.map(({ id, label, script }) => (
          <button
            key={id}
            type="button"
            className="help-panel__demo"
            data-demo={id}
            onClick={() => onRun(script)}
          >
            {label}
          </button>
        ))}
      </div>
    </aside>
  );
}
