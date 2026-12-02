import type { KeyToken } from '../components/Keypad';

/** One simulated input: a Keypad key press, or a press of Call. */
export type DemoStep =
  | { kind: 'key'; token: KeyToken }
  | { kind: 'text'; char: string }
  | { kind: 'call' };

export type DemoScript = readonly DemoStep[];

export type DemoId = 'balance' | 'transfer' | 'bus' | 'ai';

export type DemoDefinition = {
  id: DemoId;
  label: string;
  script: DemoScript;
};

const KEY_TOKENS: ReadonlySet<string> = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#']);

/** Key presses for `text`, one per character, followed by a Call press. */
function typeAndCall(text: string): DemoStep[] {
  const steps: DemoStep[] = [];
  for (const ch of text) {
    if (!KEY_TOKENS.has(ch)) throw new Error(`Invalid demo key: ${ch}`);
    steps.push({ kind: 'key', token: ch as KeyToken });
  }
  steps.push({ kind: 'call' });
  return steps;
}

/** Dial `dialCode`, then submit each reply in order. */
function buildScript(dialCode: string, replies: readonly string[]): DemoScript {
  return [dialCode, ...replies].flatMap(typeAndCall);
}

const AI_QUESTION = 'Quelle pharmacie est de garde à Kara ?';

/** Dial `*369*0#`, call, type the question one character at a time, call. */
function buildAiScript(): DemoScript {
  const steps: DemoStep[] = typeAndCall('*369*0#');
  for (const char of AI_QUESTION) steps.push({ kind: 'text', char });
  steps.push({ kind: 'call' });
  return steps;
}

export const DEMO_SCRIPTS: readonly DemoDefinition[] = [
  { id: 'balance', label: 'Check balance', script: buildScript('*369#', ['1']) },
  {
    id: 'transfer',
    label: 'Send money',
    script: buildScript('*369#', ['2', '70123456', '5000', '1']),
  },
  { id: 'bus', label: 'Bus to Kara', script: buildScript('*369#', ['3', '1']) },
  { id: 'ai', label: 'AI mode', script: buildAiScript() },
];
