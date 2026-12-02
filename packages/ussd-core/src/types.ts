/** Input to the USSD engine. `text` is "" on first dial, otherwise "*"-joined user inputs (no service code). */
export type UssdRequest = {
  text: string;
};

/** Output of the USSD engine. `CON` continues the session, `END` terminates it. */
export type UssdResponse = {
  type: 'CON' | 'END';
  body: string;
};
