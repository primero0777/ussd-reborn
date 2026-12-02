import { useEffect, useRef } from 'react';

/** Boot splash duration. Must stay under 3000 ms (Req 5.5). */
export const BOOT_DURATION_MS = 2000;

export type BootScreenProps = {
  /** Called once, after BOOT_DURATION_MS, when the boot sequence ends. */
  onDone: () => void;
};

export function BootScreen({ onDone }: BootScreenProps) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const timer = setTimeout(() => onDoneRef.current(), BOOT_DURATION_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="boot-screen" role="status">
      <span className="boot-screen__text">LINK RESTORED</span>
    </div>
  );
}
