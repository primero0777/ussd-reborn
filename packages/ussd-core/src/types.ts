/** Input to the USSD engine. `text` is "" on first dial, otherwise "*"-joined user inputs (no service code). */
export type UssdRequest = {
  text: string;
};

/** Output of the USSD engine. `CON` continues the session, `END` terminates it. */
export type UssdResponse = {
  type: 'CON' | 'END';
  body: string;
};

/** Injected AI implementation. The Core never constructs one itself. */
export type AiFunction = (prompt: string) => Promise<string>;

/** Dependencies for handleUssdAsync. Both fields optional. */
export type Deps = {
  ai?: AiFunction;
  /** Defaults to 5000 ms (AI_Deadline) when omitted. */
  timeoutMs?: number;
  /** Called when the fallback answer replaces the AI one. Reason: missing-key, timeout, empty, rejected, or the AI error's eason (e.g. http-503). Never receives the question. */
  onFallback?: (reason: string) => void;
  /** Called once per AI-mode question with where the answer came from. Never receives the question. */
  onSource?: (source: 'ai' | 'fallback') => void;
};
