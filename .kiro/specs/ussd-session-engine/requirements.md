# Requirements Document

## Introduction

The `ussd-session-engine` is the pure TypeScript state machine that powers the `*369#` USSD service. It exposes a single function, `handleUssd({ text }) -> UssdResponse`, which accepts the accumulated user input string and returns a typed response. The function is stateless — the entire session state is derived from the `text` field on each call. It lives in `packages/ussd-core` with no browser globals, no HTTP calls, and no framework imports.

## Glossary

- **Core**: The `packages/ussd-core` module — the only place that knows about USSD menus, routing, and protocol rules.
- **UssdRequest**: `{ text: string }` — the input type accepted by `handleUssd`.
- **UssdResponse**: `{ type: 'CON' | 'END'; body: string }` — the output type returned by `handleUssd`.
- **Handler**: The exported `handleUssd` function.
- **Router**: The internal `router.ts` module that parses `text` and dispatches to menu handlers.
- **respond()**: An internal helper that constructs a `UssdResponse` and throws if the full string (`type + " " + body`) exceeds 182 characters.
- **text**: The `*`-joined sequence of user inputs accumulated by the Africa's Talking gateway since the first dial. The service code is never included. `""` on first dial.
- **Segment**: One `*`-delimited part of `text` (e.g. `text = "2*90123456*5000"` has segments `["2", "90123456", "5000"]`).
- **CON**: Response type indicating the USSD session continues; the gateway shows the body and waits for input.
- **END**: Response type indicating the USSD session terminates; the gateway shows the body and closes the session.
- **FCFA**: West African CFA franc — the currency unit used in all transfer messages.
- **Togolese number**: A mobile number matching `/^\d{8}$/` — exactly 8 decimal digits, no country code.
- **Mock data**: Static in-memory data in `packages/ussd-core/src/data/`; no fetch, no file I/O.
- **Main menu**: The root CON response shown when `text === ""`.
- **Transfer flow**: The multi-step interaction beginning with segment `"2"` that collects recipient, amount, and confirmation.
- **Confirmation step**: The final step of the transfer flow where the user replies `"1"` to confirm or anything else to cancel.
- **AI stub**: The placeholder handler for option `"0"` that returns a fixed unavailability message.

## Requirements

### Requirement 1: Core contract — public API

**User Story:** As an API layer, I want a single pure function that accepts a text string and returns a typed response, so that I can delegate all USSD logic to the core without managing state.

#### Acceptance Criteria

1. THE Core SHALL export a function named `handleUssd` that accepts a `UssdRequest` and returns a `UssdResponse`.
2. THE Handler SHALL derive the entire response from the `text` field of `UssdRequest` without reading or writing any external state.
3. WHEN `handleUssd` is called with the same `text` value, THE Handler SHALL return the same `type` and `body` on every invocation (determinism).
4. THE Handler SHALL never throw an exception to its caller for any value of `text`, including empty string, non-ASCII characters, arbitrarily long strings, and strings containing only `*` characters.
5. IF any internal computation throws, THEN THE Handler SHALL return `{ type: 'END', body: 'Erreur technique. Réessayez.' }`.

### Requirement 2: Response format and length invariant

**User Story:** As an operator integrating with the Africa's Talking gateway, I want every response to conform to the CON/END prefix format and the 182-character limit, so that the gateway can render it correctly on any handset.

#### Acceptance Criteria

1. THE Handler SHALL return a `UssdResponse` where `type` is exactly `"CON"` or exactly `"END"`.
2. THE Handler SHALL return a `UssdResponse` where the string `` `${type} ${body}` `` is at most 182 characters in length.
3. THE respond() helper SHALL throw an internal error WHEN the concatenated response string would exceed 182 characters.
4. WHEN respond() throws due to a length violation, THE Handler SHALL catch the error and return `{ type: 'END', body: 'Erreur technique. Réessayez.' }`.

### Requirement 3: Main menu

**User Story:** As a user dialling `*369#`, I want to see a numbered menu of available services on first dial, so that I can select an action.

#### Acceptance Criteria

1. WHEN `text` is `""`, THE Router SHALL return a CON response containing all five menu options: `1. Solde`, `2. Envoyer`, `3. Horaires bus`, `4. Pharmacies`, `0. Assistant IA`.
2. WHEN `text` is `""`, THE Router SHALL return a CON response (session continues).
3. WHEN `text` does not begin with one of `"0"`, `"1"`, `"2"`, `"3"`, `"4"`, THE Router SHALL return an END response with a French error message.

### Requirement 4: Segment count guard

**User Story:** As a gateway integration, I want any `text` string with more segments than a flow expects to terminate the session cleanly, so that segment-position corruption never reaches menu logic.

#### Acceptance Criteria

1. WHEN `text` has exactly 1 segment that is `"1"` (balance) and there are additional segments after it (e.g. `"1*5"`), THE Router SHALL return an END response with the French message `"Choix invalide."`.
2. WHEN `text` has more segments than the maximum depth of the selected flow, THE Router SHALL return an END response with the French message `"Choix invalide."`. Maximum depths: option `1` = 1 segment, option `2` = 4 segments, option `3` = 2 segments, option `4` = 2 segments, option `0` = 2 segments.
3. THE Router SHALL apply the segment count guard before dispatching to any flow handler.

### Requirement 5: Balance inquiry (option 1)

**User Story:** As a user, I want to check my account balance by selecting option 1, so that I know how much FCFA I have available.

#### Acceptance Criteria

1. WHEN `text` is `"1"`, THE Router SHALL return an END response containing the mock account balance expressed in FCFA.
2. THE balance response SHALL be written entirely in French.
3. THE balance figure SHALL come from the static mock data in `packages/ussd-core/src/data/accounts.ts`.

### Requirement 6: Money transfer flow (option 2)

**User Story:** As a user, I want to send money to another Togolese number by selecting option 2, so that I can complete a mock transfer with explicit confirmation.

#### Acceptance Criteria

1. WHEN `text` is `"2"`, THE Router SHALL return a CON response prompting the user for a recipient phone number, written in French.
2. WHEN `text` matches `"2*<number>"` and `<number>` is a valid Togolese number (exactly 8 digits), THE Router SHALL return a CON response prompting the user for an amount in FCFA, written in French.
3. WHEN `text` matches `"2*<number>"` and `<number>` does not match `/^\d{8}$/`, THE Router SHALL return an END response with the French message `"Numéro invalide. Transfert annulé."`.
4. WHEN `text` matches `"2*<number>*<amount>"` and `<number>` is valid and `<amount>` does not match `/^[1-9]\d*$/` (i.e. not a positive integer with no leading zeros), THE Router SHALL return an END response with the French message `"Montant invalide. Transfert annulé."`.
5. WHEN `text` matches `"2*<number>*<amount>"` and `<number>` is valid and `<amount>` matches `/^[1-9]\d*$/` and the numeric value of `<amount>` exceeds the mock account balance, THE Router SHALL return an END response with a French insufficient-balance message.
6. WHEN `text` matches `"2*<number>*<amount>"` and `<number>` is valid and `<amount>` is a positive integer within the mock account balance, THE Router SHALL return a CON response showing the transfer details and asking the user to confirm with `1` or cancel with `2`, written in French.
7. WHEN `text` matches `"2*<number>*<amount>*1"` and `<number>` is valid and `<amount>` is within balance, THE Router SHALL return an END response with a French success message containing the amount in FCFA and the recipient number.
8. WHEN `text` matches `"2*<number>*<amount>*<reply>"` and `<reply>` is anything other than `"1"`, THE Router SHALL return an END response with a French cancellation message.
9. THE transfer success END response body SHALL contain the exact phrase `"Transfert confirmé"`. No other response body produced by `handleUssd` SHALL contain this phrase.
10. THE Handler SHALL return a transfer success response ONLY WHEN segment 0 of `text` is `"2"` and the last segment of `text` is `"1"` and all intermediate segments represent a valid number and a valid amount within balance and the response body contains the exact phrase `"Transfert confirmé"`.

### Requirement 7: Bus schedule lookup (option 3)

**User Story:** As a user, I want to look up bus departure times between Togolese cities by selecting option 3, so that I can plan my journey.

#### Acceptance Criteria

1. WHEN `text` is `"3"`, THE Router SHALL return a CON response listing the available routes (Lomé - Kara, Lomé - Kpalimé), written in French.
2. WHEN `text` matches `"3*<route>"` and `<route>` selects a valid route, THE Router SHALL return an END response containing the mock departure times for that route, written in French.
3. WHEN `text` matches `"3*<route>"` and `<route>` does not correspond to a valid route, THE Router SHALL return an END response with a French error message.
4. THE bus schedule data SHALL come from the static mock data in `packages/ussd-core/src/data/bus-schedules.ts`.

### Requirement 8: On-duty pharmacy lookup (option 4)

**User Story:** As a user, I want to find pharmacies currently on duty in my city by selecting option 4, so that I can get medicine after hours.

#### Acceptance Criteria

1. WHEN `text` is `"4"`, THE Router SHALL return a CON response prompting the user to select a city, written in French.
2. WHEN `text` matches `"4*<city>"` and `<city>` selects a valid city, THE Router SHALL return an END response listing the on-duty pharmacies for that city from the mock data, written in French.
3. WHEN `text` matches `"4*<city>"` and `<city>` does not correspond to a valid city, THE Router SHALL return an END response with a French error message.
4. THE pharmacy data SHALL come from the static mock data in `packages/ussd-core/src/data/pharmacies.ts`.

### Requirement 9: AI assistant stub (option 0)

**User Story:** As a product owner, I want option 0 to be reserved for a future AI agent, so that the entry point exists in the menu without blocking other features.

#### Acceptance Criteria

1. WHEN `text` is `"0"`, THE Router SHALL return a CON response prompting the user to enter a free-text request, written in French.
2. WHEN `text` matches `"0*<anything>"` where `<anything>` is any non-empty string, THE Router SHALL return an END response with the French message `Service IA disponible prochainement.`.
3. THE AI stub handler SHALL be implemented in `packages/ussd-core/src/menus/ai-stub.ts`.

### Requirement 10: Mock data isolation

**User Story:** As a developer, I want all mock data to live exclusively in `packages/ussd-core/src/data/`, so that it can be updated in one place without touching routing logic.

#### Acceptance Criteria

1. THE Core SHALL store all mock account balances in `packages/ussd-core/src/data/accounts.ts`.
2. THE Core SHALL store all mock bus timetables in `packages/ussd-core/src/data/bus-schedules.ts`.
3. THE Core SHALL store all mock pharmacy records in `packages/ussd-core/src/data/pharmacies.ts`.
4. THE Core SHALL perform no network requests and no file system reads at runtime.
5. THE Core SHALL import no browser globals (`window`, `document`) and no HTTP client libraries.

### Requirement 11: Shared type definitions

**User Story:** As a developer consuming `ussd-core` from both the API layer and the frontend, I want canonical type definitions in one file, so that I never duplicate or diverge the type contracts.

#### Acceptance Criteria

1. THE Core SHALL define `UssdRequest` and `UssdResponse` in `packages/ussd-core/src/types.ts`.
2. THE Core SHALL export `UssdRequest`, `UssdResponse`, and `handleUssd` from `packages/ussd-core/src/index.ts`.
3. THE Core SHALL NOT duplicate these type definitions in any other file within the monorepo.

### Requirement 12: Property-based correctness

**User Story:** As a CI pipeline, I want fast-check properties to hold for every possible `text` string, so that correctness is verified against arbitrary inputs, not just authored examples.

#### Acceptance Criteria

1. FOR ALL strings `text`, THE Handler SHALL return a `UssdResponse` where `type` is `"CON"` or `"END"` (type validity property).
2. FOR ALL strings `text`, THE Handler SHALL return a `UssdResponse` where `` `${type} ${body}`.length <= 182 `` (length invariant property).
3. FOR ALL strings `text`, THE Handler SHALL complete without throwing (no-throw property).
4. FOR ALL strings `text`, IF THE Handler returns `{ type: 'END', body }` where `body` contains the exact phrase `"Transfert confirmé"`, THEN ALL of the following SHALL hold: (a) `text.split('*')` has exactly 4 elements; (b) `text.split('*')[0]` is `"2"`; (c) `text.split('*')[1]` matches `/^\d{8}$/`; (d) `text.split('*')[2]` matches `/^[1-9]\d*$/` and its numeric value is less than or equal to the mock account balance; (e) `text.split('*')[3]` is `"1"` (strengthened transfer-safety property).
5. FOR ALL strings `text`, calling `handleUssd({ text })` twice SHALL return structurally equal responses (determinism property).
6. THE property tests SHALL use `fc.string()` with no restrictions as the first arbitrary for `text`, covering empty strings, strings with only `"*"` characters, long strings, and non-ASCII Unicode.
7. THE property tests SHALL ALSO use a structured arbitrary that builds `text` by joining 0 to 6 segments with `"*"`, where each segment is drawn from a pool of realistic values: menu digits `"0"`–`"4"`, valid 8-digit Togolese numbers, invalid phone numbers (wrong length, letters), valid amounts (positive integers), invalid amounts (zero, negative, non-numeric, leading zeros), amounts exceeding the mock balance, confirmation replies `"1"` and `"2"`, and random strings. All five correctness properties (12.1–12.5) SHALL be verified against both the unrestricted `fc.string()` arbitrary and the structured arbitrary in the same test suite.
8. FOR ALL strings `text`, THE Handler SHALL return a `UssdResponse` where every character in `body` belongs to the GSM 03.38 Basic Character Set or its extension table (GSM character-set property). Permitted characters include: ASCII printable characters (space through `~`), and the following accented/special characters from GSM 03.38: `é è à ù ì ò É Ç`. Forbidden characters include: `ê ô â î û ë ï ç` (lowercase c-cedilla), Unicode arrows (`→ ← ⇒`), narrow no-break space (U+202F), typographic quotes (`" " ' '`), and emoji.
