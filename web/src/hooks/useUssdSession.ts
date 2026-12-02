import { useCallback, useRef, useState } from 'react';
import type { UssdResponse } from 'ussd-core';
import { historyBuilder } from '../lib/history-builder';

export type SessionPhase = 'idle' | 'invalid' | 'session' | 'loading' | 'end';

export type SessionState = {
  phase: SessionPhase;
  dialBuffer: string;
  replyBuffer: string;
  replies: string[];
  serviceCode: string;
  sessionId: string;
  lastBody: string;
};

export const MAIN_SERVICE_CODE = '*369#';
export const AI_SERVICE_CODE = '*369*0#';
export const MOCK_PHONE_NUMBER = '+22890123456';
export const API_PATH = '/api/ussd';

export const MSG_INVALID_CODE = 'Code MMI invalide.';
export const MSG_LOADING = 'Patientez...';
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
};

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
    });
  }, [update]);

  const send = useCallback(
    async (serviceCode: string, sessionId: string, replies: string[]) => {
      update({ phase: 'loading', replies, replyBuffer: '', lastBody: MSG_LOADING });
      try {
        const res = await fetch(API_PATH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            sessionId,
            serviceCode,
            phoneNumber: MOCK_PHONE_NUMBER,
            text: historyBuilder(replies),
          }).toString(),
        });
        if (!res.ok) {
          update({ phase: 'end', lastBody: MSG_NETWORK });
          return;
        }
        const parsed = splitPrefix(await res.text());
        if (parsed === null) {
          update({ phase: 'end', lastBody: MSG_BAD_RESPONSE });
          return;
        }
        update({ phase: parsed.type === 'CON' ? 'session' : 'end', lastBody: parsed.body });
      } catch {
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
          if (KEYPAD_CHAR.test(key) || freeText) update({ replyBuffer: s.replyBuffer + key });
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

  const call = useCallback(() => {
    const s = stateRef.current;
    switch (s.phase) {
      case 'idle': {
        if (s.dialBuffer === MAIN_SERVICE_CODE || s.dialBuffer === AI_SERVICE_CODE) {
          const serviceCode = s.dialBuffer;
          const sessionId = newSessionId();
          update({ serviceCode, sessionId, dialBuffer: '' });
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
        if (s.replyBuffer !== '') update({ replyBuffer: s.replyBuffer.slice(0, -1) });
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

  return { ...view, pressKey, call, end, backspace, anyKey, getState };
}
