import { useEffect, useRef, useState } from 'react';

/** "PAS DE SIGNAL..." is shown for this long before "LINK RESTORED". */
export const NO_SIGNAL_MS = 500;

/** Total boot splash duration. Must stay under 3000 ms (Req 5.5). */
export const BOOT_DURATION_MS = 2500;

export type BootScreenProps = {
  /** Called once, after BOOT_DURATION_MS, when the boot sequence ends. */
  onDone: () => void;
};

type BootStep = 'no-signal' | 'restored';

export function BootScreen({ onDone }: BootScreenProps) {
  const [step, setStep] = useState<BootStep>('no-signal');
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const restored = setTimeout(() => setStep('restored'), NO_SIGNAL_MS);
    const done = setTimeout(() => onDoneRef.current(), BOOT_DURATION_MS);
    return () => {
      clearTimeout(restored);
      clearTimeout(done);
    };
  }, []);

  return (
    <div className="boot-screen" role="status">
      {step === 'no-signal' ? (
        <span className="boot-screen__no-signal">PAS DE SIGNAL...</span>
      ) : (
        <span className="boot-screen__text">LINK RESTORED</span>
      )}
    </div>
  );
}
