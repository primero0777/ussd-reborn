import { useEffect, useRef, useState } from 'react';
import { useUssdSession, AI_SERVICE_CODE } from '../hooks/useUssdSession';
import { BootScreen } from './BootScreen';
import { Keypad } from './Keypad';
import type { KeyId, KeyToken } from './Keypad';
import { LcdScreen } from './LcdScreen';
import { HelpPanel } from './HelpPanel';
import { PhoneShell } from './PhoneShell';
import { SoundToggle } from './SoundToggle';
import { UnderTheHood } from './UnderTheHood';
import { useSoundPreference } from '../hooks/useSoundPreference';
import { playDtmf, unlockAudio } from '../lib/dtmf';
import type { DemoScript } from '../lib/demo-scripts';

const STEP_DELAY_MS = 150;
const LOADING_POLL_MS = 20;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The boot splash renders once per page load (Req 5.3), even if the component remounts. */
let bootShown = false;

const KEYPAD_KEY = /^[0-9*#]$/;

/** Idle-screen hint, shown while the Dial_Buffer is empty. */
export const IDLE_HINT = 'Composez *369#';

export function UssdSession() {
  const session = useUssdSession();
  const { soundOn, soundRef, toggleSound } = useSoundPreference();
  const [booting, setBooting] = useState(() => !bootShown);
  const [physicalKey, setPhysicalKey] = useState<KeyId | null>(null);

  // Listeners read the latest values through refs so they are attached once.
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const bootingRef = useRef(booting);
  bootingRef.current = booting;

  const demoRunningRef = useRef(false);
  const unmountedRef = useRef(false);
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  /** Key tone, when the user turned sound on. */
  const tone = (token: KeyToken) => {
    if (soundRef.current) playDtmf(token);
  };
  const toneRef = useRef(tone);
  toneRef.current = tone;

  /** Resolves once no request is in flight (Loading_State is over). */
  const waitWhileLoading = async () => {
    while (!unmountedRef.current && sessionRef.current.getState().phase === 'loading') {
      await sleep(LOADING_POLL_MS);
    }
  };

  const runDemo = async (script: DemoScript) => {
    if (demoRunningRef.current || bootingRef.current) return; // Req 15.12
    demoRunningRef.current = true;
    try {
      // Req 15.10: discard any open session and return to idle.
      await waitWhileLoading();
      sessionRef.current.end();
      for (const step of script) {
        if (unmountedRef.current) return;
        await sleep(STEP_DELAY_MS);
        const s = sessionRef.current;
        // Same handlers the Keypad uses (Req 15.11).
        if (step.kind === 'key') {
          toneRef.current(step.token);
          s.pressKey(step.token);
        } else if (step.kind === 'text') s.pressKey(step.char);
        else s.call();
        await waitWhileLoading(); // next step only after the request finishes
      }
    } finally {
      demoRunningRef.current = false;
    }
  };

  const finishBoot = () => {
    bootShown = true;
    setBooting(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return; // Req 12.6
      if (bootingRef.current) return; // Req 5.4

      const s = sessionRef.current;
      const inEnd = s.phase === 'end' || s.phase === 'invalid';
      const aiFreeText =
        s.phase === 'session' && s.serviceCode === AI_SERVICE_CODE && e.key.length === 1;

      if (KEYPAD_KEY.test(e.key) || aiFreeText) {
        e.preventDefault();
        if (KEYPAD_KEY.test(e.key)) {
          setPhysicalKey(e.key as KeyToken);
          toneRef.current(e.key as KeyToken);
        }
        s.pressKey(e.key);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        setPhysicalKey('call');
        s.call();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setPhysicalKey('end');
        s.end();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        s.backspace();
      } else if (inEnd) {
        s.anyKey(); // Req 9.2: any key leaves the End_State
      }
    };
    const onKeyUp = () => setPhysicalKey(null);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const ignoreInput = booting;
  const body = session.phase === 'idle' ? '' : session.lastBody;
  const hint = session.phase === 'idle' && session.dialBuffer === '' ? IDLE_HINT : '';
  // Multi-tap entry is on only at the free-text prompt of *369*0#.
  const inputMode =
    session.phase === 'session' && session.serviceCode === AI_SERVICE_CODE ? session.t9.mode : null;
  const input =
    session.phase === 'idle'
      ? session.dialBuffer
      : session.phase === 'session'
        ? session.replyBuffer
        : '';

  return (
    <PhoneShell
      toolbar={
        <SoundToggle
          soundOn={soundOn}
          onToggle={() => {
            if (toggleSound()) unlockAudio();
          }}
        />
      }
      aside={
        <div className="simulator__side">
          <HelpPanel onRun={(script) => void runDemo(script)} />
          <UnderTheHood trace={session.trace} />
        </div>
      }
      screen={
        booting ? (
          // Same screen box as LcdScreen, so the boot text gets the glow and scanlines.
          <div className="lcd-screen lcd-screen--boot">
            <BootScreen onDone={finishBoot} />
          </div>
        ) : (
          <LcdScreen
            body={body}
            input={input}
            hint={hint}
            loading={session.phase === 'loading'}
            inputMode={inputMode}
          />
        )
      }
      keypad={
        <Keypad
          externalPressed={physicalKey}
          onKey={(t) => {
            if (ignoreInput) return;
            tone(t);
            session.pressKeypad(t);
          }}
          onCall={() => {
            if (!ignoreInput) session.call();
          }}
          onEnd={() => {
            if (!ignoreInput) session.end();
          }}
        />
      }
    />  );
}
