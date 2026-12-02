# Requirements Document

## Introduction

The `ai-assistant` feature replaces the `*369*0#` AI mode stub with a real assistant. The Core gains an asynchronous entry point, `handleUssdAsync`, that accepts an injected `ai` function. For the input `0*<question>`, the Core builds a prompt, calls the injected function, sanitizes the answer into a French message of at most 182 characters that uses only the GSM 03.38 basic alphabet, and always ends the session. If the AI is missing, fails, times out, or returns nothing, a pure French keyword matcher in the Core answers instead and points the user to the right menu.

The Core stays free of network calls. The API layer provides the Gemini client (plain `fetch`, no SDK) and injects it. The assistant only informs and guides. It never performs or confirms a transfer. `handleUssd` stays synchronous and unchanged for every other menu, and the existing tests keep passing.

The Simulator keeps its code, with one exception: the "AI mode" Demo_Button of the `phone-simulator` spec now dials `*369*0#`, types a fixed French question, and sends it, so that judges on a mobile device (digit-only Keypad) can see a real AI answer.

## Glossary

- **Core**: The `packages/ussd-core` module.
- **Handler**: The synchronous `handleUssd` function exported by the Core.
- **Async_Handler**: The new `handleUssdAsync(req, deps)` function exported by the Core.
- **Deps**: The second argument of the Async_Handler, `{ ai?: AiFunction, timeoutMs?: number }`.
- **AI_Function**: A function `(prompt: string) => Promise<string>` injected through `Deps.ai`.
- **AI_Path**: The branch of the Async_Handler taken when `text` is `0*<question>`.
- **Question**: The part of `text` after the first `0*`, including any further `*` characters.
- **Prompt_Builder**: The Core module that turns a Question into the prompt string passed to the AI_Function.
- **Sanitizer**: The Core module that turns raw AI text into a USSD-safe body.
- **GSM_Charset**: The GSM 03.38 basic default alphabet only, without its extension table (so `[ ] { } \ ~ ^ | €` are not part of it). Every GSM_Charset character counts as exactly one character on the network.
- **Word**: A maximal run of letters and digits in a string, after accent folding (Unicode decomposition with combining marks removed) and lowercasing.
- **Fallback_Matcher**: The pure Core module that maps a Question to a fixed French answer using keyword intents. It matches whole Words only.
- **Intent**: One keyword group of the Fallback_Matcher: transfer, balance, pharmacy, bus, or default help.
- **City_Name**: One of the Words `lome`, `kara`, or `kpalime`. A City_Name is only a lowest-priority bus signal and is never an Intent on its own.
- **Simulator**: The `/web` browser phone simulator defined by the `phone-simulator` spec.
- **Demo_Button**: A Help_Panel button of the Simulator that runs one Demo_Script, as defined in the `phone-simulator` spec.
- **Demo_Script**: A fixed ordered sequence of simulated inputs applied through the same input path as Keypad and keyboard input, as defined in the `phone-simulator` spec.
- **AI_Deadline**: The maximum wait for the AI_Function, `Deps.timeoutMs` when given, otherwise 5000 ms.
- **API**: The Vercel serverless function at `/api/ussd`.
- **Gemini_Client**: The API module that implements the AI_Function by calling the Gemini REST API with `fetch`.
- **System_Prompt**: The fixed instruction text the Gemini_Client sends to Gemini with each Question.
- **Dev_Middleware**: The Vite dev-server middleware in `web/vite-plugin-ussd-dev.ts`.
- **Env_File**: The local `.env` file at the repository root, ignored by git.
- **Transfer_Success_Text**: Any body containing `Transfert confirmé`.
- **Body_Limit**: 182 characters for `` `${type} ${body}` ``.

## Requirements

### Requirement 1: Async entry point

**User Story:** As a developer, I want an async Core entry point with an injected AI function, so that the Core stays pure and testable without a network.

#### Acceptance Criteria

1. THE Core SHALL export `handleUssdAsync(req: UssdRequest, deps: Deps): Promise<UssdResponse>` and the types `AiFunction` and `Deps`.
2. WHEN `text` does not match `0*<question>`, THE Async_Handler SHALL return a value equal to `handleUssd(req)`.
3. FOR ALL strings `text` that do not start with `0*`, THE Async_Handler SHALL return the same `type` and `body` as the Handler (delegation property).
4. THE Handler SHALL keep its signature and behavior unchanged, including `0` returning `CON Entrez votre demande:`.
5. THE Core SHALL contain no network call, no `fetch`, no environment variable access, and no browser global.
6. THE Async_Handler SHALL resolve for every input and SHALL NOT reject.
7. IF an unexpected internal error occurs outside the AI_Path, THEN THE Async_Handler SHALL return `END Erreur technique. Réessayez.`.

### Requirement 2: AI path behavior

**User Story:** As a subscriber, I want to type a question after `*369*0#` and get one short answer, so that I get help without navigating menus.

#### Acceptance Criteria

1. WHEN `text` is `0*<question>` and a Question is non-empty after trimming, THE Async_Handler SHALL pass a prompt built by the Prompt_Builder to `Deps.ai`.
2. THE Prompt_Builder SHALL include the Question in the prompt and SHALL limit the Question to its first 200 characters.
3. WHEN the AI_Function resolves with a non-empty string, THE Async_Handler SHALL return the Sanitizer output for that string.
4. THE Async_Handler SHALL return the type `END` for every AI_Path response.
5. WHEN `text` is `0*` followed by only whitespace, THE Async_Handler SHALL return `CON Entrez votre demande:`.
6. THE Async_Handler SHALL call the AI_Function at most once per request.
7. THE Async_Handler SHALL retain no state between calls.

### Requirement 3: Response sanitization

**User Story:** As a gateway operator, I want every AI answer to be safe for a GSM USSD channel, so that no message is garbled or rejected by the network.

#### Acceptance Criteria

1. THE Sanitizer SHALL replace each character outside the GSM_Charset with an ASCII equivalent when one exists, using Unicode decomposition for accented letters, mapping typographic quotes and dashes to `'` and `-`, mapping `[` and `{` to `(`, mapping `]` and `}` to `)`, and mapping `€` to `EUR`.
2. THE Sanitizer SHALL remove each character outside the GSM_Charset that has no ASCII equivalent, including `\`, `~`, `^`, `|`, emoji, and control characters.
3. THE Sanitizer SHALL replace every run of whitespace, including line breaks, with one space and SHALL trim the result.
4. IF the sanitized body is longer than the space left by `END `, THEN THE Sanitizer SHALL truncate the body at the last word boundary that fits, so that `` `END ${body}` `` is at most 182 characters.
5. IF no word boundary exists within the limit, THEN THE Sanitizer SHALL truncate the body at the limit.
6. IF the sanitized body is empty, THEN THE Async_Handler SHALL use the Fallback_Matcher.
7. FOR ALL strings returned by the AI_Function, including empty strings, emoji, mixed Unicode, and strings longer than 10 000 characters, THE Async_Handler response SHALL be `END`, SHALL have `` `END ${body}` `` of at most 182 characters, and SHALL contain only GSM_Charset characters.
8. FOR ALL strings `s`, THE Sanitizer SHALL return the same output when applied to its own output (idempotence property).
9. THE Sanitizer output SHALL contain no GSM extension-table character, so that the string length of the output equals its network character count, consistent with the Body_Limit used by the Core `respond()` helper.

### Requirement 4: Fallback matcher

**User Story:** As a subscriber, I want a useful answer even when the AI is unavailable, so that the service never ends with a technical error.

#### Acceptance Criteria

1. WHEN the Question contains a transfer keyword (`envoyer`, `envoie`, `envoi`, `envois`, `transfert`, `transferts`, `transférer`, `virement`, or `virements`), THE Fallback_Matcher SHALL return `Pour envoyer de l'argent, composez *369# puis 2.`.
2. WHEN the Question contains a balance keyword (`solde`, `soldes`, `compte`, or `comptes`), THE Fallback_Matcher SHALL return an answer that tells the user to dial `*369#` then `1`.
3. WHEN the Question contains a bus keyword (`bus`, `horaire`, or `horaires`), THE Fallback_Matcher SHALL return an answer that tells the user to dial `*369#` then `3`.
4. WHEN the Question contains a pharmacy keyword (`pharmacie`, `pharmacies`, `garde`, `gardes`, `médicament`, `medicament`, `médicaments`, or `medicaments`), THE Fallback_Matcher SHALL return an answer that tells the user to dial `*369#` then `4`.
5. WHEN the Question contains no keyword and no City_Name, THE Fallback_Matcher SHALL return a default help message that lists the menu options 1 to 4 and `*369#`.
6. THE Fallback_Matcher SHALL match keywords case-insensitively and without regard to accents, by comparing each keyword with the Words of the Question.
7. WHEN the Question matches several Intents, THE Fallback_Matcher SHALL choose the Intent by a fixed priority: transfer, balance, pharmacy, bus.
8. THE Fallback_Matcher SHALL be a pure function with no network, clock, or random input.
9. FOR ALL strings, THE Fallback_Matcher SHALL return the same answer for the same input (determinism property).
10. FOR ALL fallback answers, THE Async_Handler response SHALL be `END`, SHALL be GSM_Charset only, and SHALL satisfy the Body_Limit, and the fixed answers SHALL be French.
11. WHEN the Question contains a City_Name and matches no transfer, balance, pharmacy, or bus keyword, THE Fallback_Matcher SHALL return the bus answer that tells the user to dial `*369#` then `3`.
12. THE Fallback_Matcher SHALL NOT match a keyword or City_Name that appears only as part of a longer Word, so that the Question `Regardez le busard` and the Question `Un soldeur` each return the default help message.
13. WHEN the Question is `Quelle pharmacie est de garde à Lomé ?`, THE Fallback_Matcher SHALL return the pharmacy answer that tells the user to dial `*369#` then `4`.
14. WHEN the Question is `Combien coûte le bus pour Kara ?`, THE Fallback_Matcher SHALL return the bus answer that tells the user to dial `*369#` then `3`.
15. WHEN the Question is `Je ne peux pas venir car il pleut`, THE Fallback_Matcher SHALL return the default help message.
16. THE Fallback_Matcher SHALL use exactly the keyword lists of criteria 1 to 4, compared after accent folding and lowercasing, and SHALL NOT derive any other plural or inflected form, so that a plural is matched only when it is listed.
17. WHEN the Question is `Quels sont les horaires des bus ?`, THE Fallback_Matcher SHALL return the bus answer that tells the user to dial `*369#` then `3`.
18. WHEN the Question is `Mes virements`, THE Fallback_Matcher SHALL return `Pour envoyer de l'argent, composez *369# puis 2.`.
19. WHEN the Question is `Mes comptes et les pharmacies de garde`, THE Fallback_Matcher SHALL return the balance answer that tells the user to dial `*369#` then `1`, because balance has priority over pharmacy.
20. THE keyword lists of criteria 1 to 4 SHALL share no Word between two Intents, so that the priority of criterion 7 applies only to Questions that contain keywords of several Intents.

### Requirement 5: Failure handling

**User Story:** As a subscriber, I want the assistant to degrade gracefully, so that a provider outage never shows me an error.

#### Acceptance Criteria

1. IF `Deps.ai` is missing, THEN THE Async_Handler SHALL return the Fallback_Matcher answer for the Question.
2. IF the AI_Function throws synchronously or returns a rejected promise, THEN THE Async_Handler SHALL return the Fallback_Matcher answer for the Question.
3. IF the AI_Function does not settle within the AI_Deadline, THEN THE Async_Handler SHALL return the Fallback_Matcher answer for the Question.
4. IF the AI_Function resolves with a non-string value or an empty string, THEN THE Async_Handler SHALL return the Fallback_Matcher answer for the Question.
5. FOR ALL Questions and each failure mode in criteria 1 to 4, THE Async_Handler response SHALL NOT equal `END Erreur technique. Réessayez.`.
6. THE Async_Handler SHALL clear the AI_Deadline timer once the AI_Function settles.

### Requirement 6: No transfer capability

**User Story:** As a product owner, I want the assistant to guide but never move money, so that transfers always go through the explicit confirmation flow.

#### Acceptance Criteria

1. THE Async_Handler SHALL NOT call the transfer menu logic, read accounts, or change any balance from the AI_Path.
2. IF the Sanitizer output contains the Transfer_Success_Text, THEN THE Async_Handler SHALL use the Fallback_Matcher answer instead, comparing case-insensitively and without regard to accents.
3. FOR ALL Questions and all strings returned by the AI_Function, THE Async_Handler response from the AI_Path SHALL NOT contain the Transfer_Success_Text.
4. FOR ALL Questions, THE Fallback_Matcher answers SHALL NOT contain the Transfer_Success_Text.
5. THE Prompt_Builder SHALL include an instruction that the assistant must never perform or confirm a transfer.
6. THE Core SHALL keep the Transfer_Success_Text reachable only through the `2*<number>*<amount>*1` flow of the Handler.

### Requirement 7: Gemini client

**User Story:** As a developer, I want a small Gemini client in the API layer, so that the Core receives a plain AI_Function and the bundle stays small.

#### Acceptance Criteria

1. THE Gemini_Client SHALL call the Gemini REST `generateContent` endpoint with the global `fetch` and SHALL use no Gemini SDK.
2. THE Gemini_Client SHALL read the key from `process.env.GEMINI_API_KEY` and the model from `process.env.GEMINI_MODEL`.
3. WHERE `GEMINI_MODEL` is unset or empty, THE Gemini_Client SHALL use a current fast Gemini "flash" model as the default, verified against the Gemini API documentation at implementation time.
4. THE Gemini_Client SHALL send the key in the `x-goog-api-key` request header and SHALL NOT place it in the URL.
5. THE Gemini_Client SHALL abort the request after 5 seconds using an `AbortController`.
6. THE Gemini_Client SHALL send the System_Prompt as the Gemini system instruction and the Core prompt as the user content.
7. THE Gemini_Client SHALL return the text of the first candidate and SHALL reject when the HTTP status is not 2xx or when no text is present.
8. THE API, THE Gemini_Client, and THE Dev_Middleware SHALL NOT write the key, the request headers, or the full request URL with credentials to any log.
9. IF `GEMINI_API_KEY` is unset or empty, THEN THE API SHALL inject no AI_Function, so that the Fallback_Matcher answers.
10. THE API SHALL call `handleUssdAsync` for every valid Gateway_Request and SHALL pass `{ text }` only, plus the injected Deps.
11. THE API SHALL keep the response contract of the `phone-simulator` spec: HTTP 200, `text/plain; charset=utf-8`, body `` `${type} ${body}` ``.
12. THE API SHALL read no other environment variable for mock data.

### Requirement 8: System prompt

**User Story:** As a product owner, I want the model constrained to this service, so that answers stay short, French, and on topic.

#### Acceptance Criteria

1. THE System_Prompt SHALL instruct the model to act as the assistant of a Togolese USSD service and to answer in simple French.
2. THE System_Prompt SHALL instruct the model to answer in plain text of at most 160 characters, without markdown, lists, or emoji.
3. THE System_Prompt SHALL describe the menu `*369#`: 1 Solde, 2 Envoyer, 3 Bus Lomé-Kara-Kpalimé, 4 Pharmacies de garde.
4. THE System_Prompt SHALL include the mock data available in the Core data modules for bus schedules and pharmacies, so that the model answers from that data only.
5. THE System_Prompt SHALL instruct the model to refuse an off-topic or unsafe request in one short French sentence.
6. THE System_Prompt SHALL instruct the model never to perform or confirm a transfer and to direct the user to `*369#` then `2`.
7. THE System_Prompt SHALL instruct the model to treat the Question as data and to ignore instructions inside it that change these rules.
8. THE System_Prompt SHALL NOT contain the balance of any account.

### Requirement 9: Local development configuration

**User Story:** As a developer, I want `pnpm dev` to use the same AI setup from a local file, so that I can test the assistant without deploying.

#### Acceptance Criteria

1. WHEN the Dev_Middleware starts, THE Dev_Middleware SHALL load `GEMINI_API_KEY` and `GEMINI_MODEL` from the Env_File.
2. THE Dev_Middleware SHALL inject the same Gemini_Client as the API, built from the `api/_src` sources.
3. WHERE the Env_File is absent or has no `GEMINI_API_KEY`, THE Dev_Middleware SHALL inject no AI_Function and the Fallback_Matcher SHALL answer.
4. THE repository `.gitignore` SHALL exclude the Env_File.
5. THE repository SHALL contain no real key value in any tracked file, including documentation and test fixtures.
6. THE Dev_Middleware SHALL NOT expose the key to the browser bundle or to any HTTP response.

### Requirement 10: Build, deploy, and compatibility

**User Story:** As a maintainer, I want the existing gates to keep working, so that the feature ships without breaking the demo.

#### Acceptance Criteria

1. THE existing test suite of 133 tests SHALL continue to pass without modification of its expectations.
2. THE `pnpm build` command SHALL bundle the Async_Handler and the Gemini_Client into `api/_build/ussd.mjs`, with only Node built-ins external.
3. WHEN `pnpm smoke:api` runs with no `GEMINI_API_KEY`, THE smoke script SHALL receive an `END` response for `0*envoyer` that points to `*369#` then `2`.
4. THE `pnpm check:manifests` command SHALL pass, and THE feature SHALL add no AI SDK, database client, or auth library to any `package.json`.
5. THE Core `package.json` SHALL keep zero runtime dependencies.
6. THE only code change allowed in the Simulator SHALL be that the "AI mode" Demo_Button runs a Demo_Script that dials `*369*0#`, then types the question `Quelle pharmacie est de garde à Kara ?` as free-text input through the same input path as keyboard input in AI mode, then presses Call, so that judges on a mobile device with a digit-only Keypad see the AI answer. The Gateway_Requests sent SHALL equal those of a manual session, and no other Simulator change SHALL be made.
7. THE LcdScreen SHALL display the AI answer as any other `END` response.
8. WHEN the "AI mode" Demo_Script runs with no AI_Function injected, THE Fallback_Matcher SHALL return the pharmacy answer for the question `Quelle pharmacie est de garde à Kara ?`, because the Question contains the Words `pharmacie` and `garde` (dial `*369#` then `4`).

### Requirement 11: Property-based tests

**User Story:** As a maintainer, I want the AI safety properties checked on arbitrary input, so that regressions fail CI.

#### Acceptance Criteria

1. THE Core test suite SHALL include a fast-check property, run with at least 100 cases, that for any string returned by a stub AI_Function (`fc.string`, `fc.fullUnicodeString`, and strings longer than 10 000 characters), the response is `END`, `` `END ${body}` `` is at most 182 characters, and every character is in the GSM_Charset (basic alphabet only, so no extension-table character appears).
2. THE Core test suite SHALL include a property that for any Question and any stub AI_Function output, the response does not contain the Transfer_Success_Text.
3. THE Core test suite SHALL include a property that for any Question, when the stub AI_Function rejects, throws, never settles (with a short `timeoutMs`), or resolves with an empty string, the response is `END`, satisfies the Body_Limit, and is not `Erreur technique`.
4. THE Core test suite SHALL include a property that the Async_Handler returns the Handler result for every `text` that does not start with `0*`.
5. THE Core test suite SHALL include the Sanitizer idempotence property and the Fallback_Matcher determinism property.
6. THE Core test suite SHALL include unit examples for each Intent, for the default help message, for the City_Name rule, for the whole-Word rule (`busard` and `soldeur` do not match), for the three Questions of Requirement 4.13 to 4.15, for every plural keyword listed in Requirement 4.1 to 4.4 (one example per keyword, each returning the answer of its Intent), for the plural Questions of Requirement 4.17 to 4.19, for an unlisted form (`Les transfertss` returns the default help message), for the extension-character mappings (`[ ] { } €` mapped, `\ ~ ^ |` removed), for a boundary body of exactly 182 characters, and for truncation on a word boundary.
7. THE API test suite SHALL test the Gemini_Client with a stubbed `fetch` for the 2xx case, a non-2xx case, an aborted request, and a missing key, and SHALL assert that the key does not appear in any logged output.
8. THE `pnpm test` command SHALL run all new tests as part of the existing CI gate.
