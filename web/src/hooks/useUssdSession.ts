import { useCallback, useRef, useState } from 'react';
import type { UssdResponse } from 'ussd-core';
import { historyBuilder } from '../lib/history-builder';
import { T9_INITIAL_META, t9Press, type T9Meta } from '../t9';
import type { KeyToken } from '../components/Keypad';

export type SessionPhase = 'idle' | 'invalid' | 'session' | 'loading' | 'end';

/** Where an answer came from, as reported by the X-Ussd-Source response header. */
export type TraceSource = 'core' | 'ai' | 'fallback';

/** One request/response exchange, for the Under the Hood panel. */
export type TraceEntry = {
  id: number;
  /** The 	ext field sent to the API. */
  text: string;
  /** Raw gateway reply (CON ... / END ...), or a short note when none arrived. */
  response: string;
  /** HTTP status, or null when the request never completed. */
  status: number | null;
  ms: number;
  source: TraceSource | null;
};

/** Newest entries kept per page load; older ones are dropped. */
export const MAX_TRACE_ENTRIES = 50;

function readSource(res: Response): TraceSource | null {
  const value = res.headers?.get('X-Ussd-Source');
  return value === 'core' || value === 'ai' || value === 'fallback' ? value : null;
}

export type SessionState = {
  phase: SessionPhase;
  dialBuffer: string;
  replyBuffer: string;
  replies: string[];
  serviceCode: string;
  sessionId: string;
  lastBody: string;
  /** Exchanges of the current session, oldest first. Cleared when a new session is dialled. */
  trace: TraceEntry[];
  /** Multi-tap state (AI free text only): capital mode and the letter being typed. */
  t9: T9Meta;
};

export const MAIN_SERVICE_CODE = '*369#';
export const AI_SERVICE_CODE = '*369*0#';
export const MOCK_PHONE_NUMBER = '+22890123456';
export const API_PATH = '/api/ussd';

export const MSG_INVALID_CODE = 'Code MMI invalide.';
export const MSG_LOADING = 'Exécution du code USSD...';
export const MSG_NETWORK = 'Erreur réseau. Réessayez.';
export const MSG_BAD_RESPONSE = 'Réponse invalide.';

const KEYPAD_CHAR = /^[0-9*#]$/;

const INITIAL: SessionState = {
  phase: 'idle',
  dialBuffer: '',
  replyBuffer: '',
  replies: [],
  serviceCode: '',
  sessionId: '',
  lastBody: '',
  trace: [],
  t9: T9_INITIAL_META,
};

let nextTraceId = 1;

function newSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Splits the `CON `/`END ` prefix off a gateway body. The body itself is never inspected. */
function splitPrefix(raw: string): { type: UssdResponse['type']; body: string } | null {
  if (raw.startsWith('CON ')) return { type: 'CON', body: raw.slice(4) };
  if (raw.startsWith('END ')) return { type: 'END', body: raw.slice(4) };
  return null;
}

export type UssdSessionApi = SessionState & {
  /** Digit, `*`, `#`, or (AI mode only) any single free-text character. */
  pressKey: (key: string) => void;
  /** On-screen keypad press: multi-tap text at the AI prompt, otherwise like pressKey. */
  pressKeypad: (key: KeyToken, now?: number) => void;
  call: () => void;
  end: () => void;
  backspace: () => void;
  /** Any other key: only meaningful in the End_State / invalid-code screen, where it returns to idle. */
  anyKey: () => void;
  /** Latest state, readable synchronously (not subject to render lag). */
  getState: () => SessionState;
};

export function useUssdSession(): UssdSessionApi {
  const stateRef = useRef<SessionState>(INITIAL);
  const [view, setView] = useState<SessionState>(INITIAL);

  const update = useCallback((patch: Partial<SessionState>) => {
    stateRef.current = { ...stateRef.current, ...patch };
    setView(stateRef.current);
  }, []);

  const toIdle = useCallback(() => {
    update({
      phase: 'idle',
      dialBuffer: '',
      replyBuffer: '',
      replies: [],
      serviceCode: '',
      lastBody: '',
      t9: T9_INITIAL_META,
    });
  }, [update]);

  const send = useCallback(
    async (serviceCode: string, sessionId: string, replies: string[]) => {
      update({ phase: 'loading', replies, replyBuffer: '', lastBody: MSG_LOADING, t9: T9_INITIAL_META });
      const text = historyBuilder(replies);
      const startedAt = performance.now();
      const record = (response: string, status: number | null, source: TraceSource | null) => {
        const entry: TraceEntry = {
          id: nextTraceId++,
          text,
          response,
          status,
          ms: Math.round(performance.now() - startedAt),
          source,
        };
        update({ trace: [...stateRef.current.trace, entry].slice(-MAX_TRACE_ENTRIES) });
      };
      try {
        const res = await fetch(API_PATH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            sessionId,
            serviceCode,
            phoneNumber: MOCK_PHONE_NUMBER,
            text,
          }).toString(),
        });
        if (!res.ok) {
          record(`HTTP ${res.status}`, res.status, null);
          update({ phase: 'end', lastBody: MSG_NETWORK });
          return;
        }
        const raw = await res.text();
        record(raw, res.status, readSource(res));
        const parsed = splitPrefix(raw);
        if (parsed === null) {
          update({ phase: 'end', lastBody: MSG_BAD_RESPONSE });
          return;
        }
        update({ phase: parsed.type === 'CON' ? 'session' : 'end', lastBody: parsed.body });
      } catch {
        record('(no response)', null, null);
        update({ phase: 'end', lastBody: MSG_NETWORK });
      }
    },
    [update],
  );

  const pressKey = useCallback(
    (key: string) => {
      const s = stateRef.current;
      switch (s.phase) {
        case 'idle':
          if (KEYPAD_CHAR.test(key)) update({ dialBuffer: s.dialBuffer + key });
          return;
        case 'session': {
          const freeText = s.serviceCode === AI_SERVICE_CODE && key.length === 1;
          // Typing on the PC keyboard validates any letter still being typed on the keypad.
          if (KEYPAD_CHAR.test(key) || freeText) {
            // A letter typed on the PC keyboard also uses up a pending capital.
            const mode = /\p{L}/u.test(key) ? 'abc' : s.t9.mode;
            update({ replyBuffer: s.replyBuffer + key, t9: { mode, pending: null } });
          }
          return;
        }
        case 'invalid':
        case 'end':
          toIdle();
          return;
        case 'loading':
          return;
      }
    },
    [update, toIdle],
  );

  /**
   * A key of the on-screen keypad. At the AI free-text prompt it is multi-tap text entry;
   * everywhere else it is the same as pressKey. 
ow is the time of the press, in ms.
   */
  const pressKeypad = useCallback(
    (key: KeyToken, now: number = performance.now()) => {
      const s = stateRef.current;
      if (s.phase === 'session' && s.serviceCode === AI_SERVICE_CODE) {
        const next = t9Press({ text: s.replyBuffer, ...s.t9 }, key, now);
        update({ replyBuffer: next.text, t9: { mode: next.mode, pending: next.pending } });
        return;
      }
      pressKey(key);
    },
    [update, pressKey],
  );

  const call = useCallback(() => {
    const s = stateRef.current;
    switch (s.phase) {
      case 'idle': {
        if (s.dialBuffer === MAIN_SERVICE_CODE || s.dialBuffer === AI_SERVICE_CODE) {
          const serviceCode = s.dialBuffer;
          const sessionId = newSessionId();
          update({ serviceCode, sessionId, dialBuffer: '', trace: [] });
          void send(serviceCode, sessionId, serviceCode === AI_SERVICE_CODE ? ['0'] : []);
        } else {
          update({ phase: 'invalid', lastBody: MSG_INVALID_CODE });
        }
        return;
      }
      case 'session': {
        if (s.replyBuffer === '') return;
        void send(s.serviceCode, s.sessionId, [...s.replies, s.replyBuffer]);
        return;
      }
      case 'invalid':
      case 'end':
        toIdle();
        return;
      case 'loading':
        return;
    }
  }, [update, send, toIdle]);

  const end = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'loading') return;
    toIdle();
  }, [toIdle]);

  const backspace = useCallback(() => {
    const s = stateRef.current;
    switch (s.phase) {
      case 'idle':
        if (s.dialBuffer !== '') update({ dialBuffer: s.dialBuffer.slice(0, -1) });
        return;
      case 'session':
        if (s.replyBuffer !== '') {
          const next = t9Press({ text: s.replyBuffer, ...s.t9 }, '*', 0);
          update({ replyBuffer: next.text, t9: { mode: next.mode, pending: null } });
        }
        return;
      case 'invalid':
      case 'end':
        toIdle();
        return;
      case 'loading':
        return;
    }
  }, [update, toIdle]);

  const anyKey = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'end' || s.phase === 'invalid') toIdle();
  }, [toIdle]);

  const getState = useCallback(() => stateRef.current, []);

  return { ...view, pressKey, pressKeypad, call, end, backspace, anyKey, getState };
}
