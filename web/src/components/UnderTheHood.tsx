import { useId, useState } from 'react';
import type { TraceEntry } from '../hooks/useUssdSession';

export const MOBILE_QUERY = '(max-width: 599px)';

/** Collapsed on first render when the viewport is a phone. */
function startsCollapsed(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches;
}

export type UnderTheHoodProps = {
  /** Exchanges of the current session, oldest first. */
  trace: readonly TraceEntry[];
};

/** Live view of the USSD protocol: each request sent and the raw reply. Outside the LCD, so English. */
export function UnderTheHood({ trace }: UnderTheHoodProps) {
  const [collapsed, setCollapsed] = useState(startsCollapsed);
  const bodyId = useId();
  // Newest first, so the latest exchange is always at the top.
  const entries = [...trace].reverse();

  return (
    <aside className="hood" aria-label="Under the hood">
      <div className="hood__header">
        <h2 className="hood__title">Under the hood</h2>
        <button
          type="button"
          className="hood__toggle"
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? 'Show' : 'Hide'}
        </button>
      </div>
      <div id={bodyId} className="hood__body" hidden={collapsed}>
        {entries.length === 0 ? (
          <p className="hood__empty">
            Dial <code>*369#</code> to watch each request and reply.
          </p>
        ) : (
          <ol className="hood__list">
            {entries.map((e) => (
              <li key={e.id} className="hood__entry">
                <div className="hood__line hood__line--request">
                  <span className="hood__arrow" aria-label="Request">
                    {'>'}
                  </span>
                  <span>
                    POST /api/ussd
                    <br />
                    text=&quot;{e.text}&quot;
                  </span>
                </div>
                <div className="hood__line hood__line--response">
                  <span className="hood__arrow" aria-label="Response">
                    {'<'}
                  </span>
                  <span className="hood__raw">{e.response}</span>
                </div>
                <div className="hood__meta">
                  <span className="hood__ms">{e.ms} ms</span>
                  {e.status !== null && e.status !== 200 && (
                    <span className="hood__status">HTTP {e.status}</span>
                  )}
                  {e.source === 'ai' && <span className="hood__badge hood__badge--ai">AI</span>}
                  {e.source === 'fallback' && (
                    <span className="hood__badge hood__badge--fallback">FALLBACK</span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </aside>
  );
}
