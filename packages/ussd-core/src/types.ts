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
};
