# Requirements Document

## Introduction

The `phone-simulator` feature delivers the two outer layers of USSD Reborn: the `/api/ussd` HTTP endpoint and the `/web` feature-phone simulator. The API accepts Africa's Talking gateway requests (form-encoded or JSON), delegates every decision to `handleUssd` from `packages/ussd-core`, and returns a `text/plain` `CON ...` or `END ...` body. The web app renders a phosphor-green feature phone, lets the user dial `*369#` or `*369*0#`, and drives a stateless USSD session by sending the `*`-joined reply history on each step. A local dev middleware serves the same endpoint under `pnpm dev` without a Vercel login.

Neither layer implements menus, routing, validation of transfers, or the 182-character limit. Those rules live only in `ussd-core` (see the `ussd-session-engine` spec).

## Glossary

- **Core**: The `packages/ussd-core` module that exports `handleUssd`.
- **Handler**: The `handleUssd` function exported by the Core.
- **API**: The Vercel serverless function at `/api/ussd` (`api/ussd.ts`).
- **Gateway_Request**: A POST request in Africa's Talking format with fields `sessionId`, `serviceCode`, `phoneNumber`, and `text`.
- **Gateway_Response**: The `text/plain` body `CON <body>` or `END <body>` returned by the API.
- **Request_Parser**: The API module that converts a Gateway_Request body (form-encoded or JSON) into typed fields.
- **Dev_Middleware**: A Vite dev-server middleware that serves `POST /api/ussd` by calling the Request_Parser and the Handler in-process.
- **Simulator**: The React + Vite application in `/web`.
- **PhoneShell**: The component that renders the phone body, screen bezel, and keypad frame.
- **LcdScreen**: The component that renders text on the phosphor-green screen with a blinking cursor.
- **Keypad**: The component that renders keys `0`-`9`, `*`, `#`, Call, and End.
- **BootScreen**: The component that renders the `LINK RESTORED` splash.
- **UssdSession**: The component that manages the dial buffer, the session state, and calls to the API. The Simulator also provides an English Judge help panel with one-click demos, and a mobile layout.
- **Session_Hook**: The `useUssdSession` hook that holds session state and performs API calls.
- **History_Builder**: The pure function in `/web` that joins the ordered list of user replies with `*` to produce the `text` field.
- **Replies**: The ordered list of strings the user has submitted since the dial, excluding the service code.
- **Dial_Buffer**: The characters the user has typed while the Simulator is in the idle state.
- **Service_Code**: Either `*369#` (main menu) or `*369*0#` (AI mode stub).
- **Idle_State**: The state in which no USSD session is open and the LcdScreen shows the dial prompt.
- **Session_State**: The state in which the last Gateway_Response was `CON` and the Simulator awaits a reply.
- **End_State**: The state in which the last Gateway_Response was `END` and the Simulator shows the final message until a key is pressed.
- **Loading_State**: The state in which a request is in flight.
- **Help_Panel**: The English-language panel rendered next to the phone, outside the LcdScreen, that explains how to use the Simulator and offers Demo_Buttons.
- **Demo_Button**: A Help_Panel button that runs one Demo_Script.
- **Demo_Script**: A fixed ordered sequence of simulated key presses, applied through the same input path as Keypad presses.
- **Wrapped_Text**: The response body after line wrapping at the LcdScreen column width, with the line breaks of the body preserved.
- **Mobile_Viewport**: A browser viewport narrower than 600 CSS pixels.
- **CON / END**: The response type prefixes defined by the Core.

## Requirements

### Requirement 1: API request parsing

**User Story:** As a gateway operator, I want the API to accept both form-encoded and JSON bodies, so that Africa's Talking and manual test clients can both call the endpoint.

#### Acceptance Criteria

1. WHEN a POST request with content type `application/x-www-form-urlencoded` is received, THE Request_Parser SHALL extract `sessionId`, `serviceCode`, `phoneNumber`, and `text` from the form body.
2. WHEN a POST request with content type `application/json` is received, THE Request_Parser SHALL extract `sessionId`, `serviceCode`, `phoneNumber`, and `text` from the JSON body.
3. WHEN the `text` field is absent from a valid body, THE Request_Parser SHALL treat `text` as the empty string.
4. FOR ALL Gateway_Request field sets, encoding the fields as form-urlencoded and as JSON SHALL produce equal parsed `text` values (format-equivalence property).
5. IF the request method is not POST, THEN THE API SHALL respond with HTTP status 405 and an `Allow: POST` header.
6. IF the body cannot be parsed for its declared content type, THEN THE API SHALL respond with HTTP status 400 and the `text/plain` body `END Requête invalide.`.
7. IF the content type is neither `application/x-www-form-urlencoded` nor `application/json`, THEN THE API SHALL respond with HTTP status 415 and the `text/plain` body `END Requête invalide.`.

### Requirement 2: API response format

**User Story:** As a gateway operator, I want the API to answer exactly as a real USSD gateway expects, so that the endpoint is usable with Africa's Talking.

#### Acceptance Criteria

1. WHEN a valid Gateway_Request is received, THE API SHALL call the Handler with `{ text }` only and SHALL NOT pass `sessionId`, `serviceCode`, or `phoneNumber` to the Handler.
2. WHEN the Handler returns `{ type, body }`, THE API SHALL respond with HTTP status 200, the header `Content-Type: text/plain; charset=utf-8`, and the body `` `${type} ${body}` ``.
3. THE API SHALL return a Gateway_Response of at most 182 characters for every valid Gateway_Request.
4. THE API SHALL store no session state between requests.
5. FOR ALL strings `text`, THE API response body SHALL equal `` `${r.type} ${r.body}` `` where `r` is `handleUssd({ text })` (delegation property).
6. THE API SHALL import `handleUssd` and the shared types from the Core and SHALL define no menu text, routing, or validation of its own.

### Requirement 3: Local development without Vercel login

**User Story:** As a developer, I want `pnpm dev` to serve the API locally without a Vercel account, so that I can run the full simulator offline.

#### Acceptance Criteria

1. WHEN a developer runs `pnpm dev` at the repository root, THE Dev_Middleware SHALL serve `POST /api/ussd` on the Vite dev-server origin.
2. THE Dev_Middleware SHALL reuse the same Request_Parser and response formatter as the API, so that dev and production responses are identical for identical requests.
3. THE Dev_Middleware SHALL require no Vercel authentication, no Vercel CLI, and no environment variables.
4. WHEN the Simulator is served by the Vite dev server, THE Simulator SHALL call the API using the relative path `/api/ussd`.
5. IF a request to the Dev_Middleware uses a method other than POST, THEN THE Dev_Middleware SHALL respond with the same status and headers as the API (Requirement 1, criterion 5).

### Requirement 4: Feature phone layout

**User Story:** As a user, I want to see a Nokia-era feature phone in the browser, so that the simulation feels authentic.

#### Acceptance Criteria

1. THE PhoneShell SHALL render a phone body in colour `#0f0f0f` that contains the LcdScreen and the Keypad.
2. THE Keypad SHALL render keys `0`, `1`, `2`, `3`, `4`, `5`, `6`, `7`, `8`, `9`, `*`, `#`, Call, and End.
3. THE LcdScreen SHALL render text in a monospace font, in phosphor green (`#39ff14` or a similar green), on a `#1a2e1a` background.
4. THE LcdScreen SHALL render a blinking cursor at the end of the displayed text.
5. THE Simulator SHALL use no shadows, no gradients, and no animation other than the cursor blink and the boot sequence, with exactly two visual exceptions limited to the LcdScreen: a light phosphor glow (a green `text-shadow` on LcdScreen text) and a subtle, static CRT scanline overlay on the screen. WHILE the user agent reports `prefers-reduced-motion: reduce`, THE Simulator SHALL run no animation.
6. THE Simulator SHALL display only French text on the LcdScreen, except for the BootScreen text `LINK RESTORED`. This requirement applies to the LcdScreen only; the Help_Panel is exempt (see Requirement 15).

### Requirement 5: Boot screen

**User Story:** As a user, I want a short boot splash when the page loads, so that the phone feels like it has just come back to life.

#### Acceptance Criteria

1. WHEN the Simulator mounts, THE BootScreen SHALL render the text `LINK RESTORED` with a glitch effect on the LcdScreen.
2. WHEN the boot sequence ends, THE Simulator SHALL switch to the Idle_State.
3. THE BootScreen SHALL render once per page load and SHALL NOT render again after the user returns to the Idle_State.
4. WHILE the BootScreen is displayed, THE Simulator SHALL ignore Keypad presses and PC keyboard input.
5. THE BootScreen SHALL finish within 3 seconds of mounting.

### Requirement 6: Dialling a service code

**User Story:** As a user, I want to type a service code and press Call, so that I can open a USSD session.

#### Acceptance Criteria

1. WHILE the Simulator is in the Idle_State, THE UssdSession SHALL append each pressed digit, `*`, or `#` to the Dial_Buffer and display the Dial_Buffer on the LcdScreen.
2. WHILE the Simulator is in the Idle_State, WHEN the user presses End or Escape, THE UssdSession SHALL clear the Dial_Buffer.
3. WHEN the user presses Call or Enter and the Dial_Buffer equals `*369#`, THE Session_Hook SHALL send a Gateway_Request with `text` equal to `""`.
4. WHEN the user presses Call or Enter and the Dial_Buffer equals `*369*0#`, THE Session_Hook SHALL send a Gateway_Request with `text` equal to `"0"`.
5. IF the user presses Call or Enter and the Dial_Buffer is neither `*369#` nor `*369*0#`, THEN THE UssdSession SHALL display the French message `Code MMI invalide.` and return to the Idle_State on the next key press.
6. THE UssdSession SHALL send the Service_Code fields `serviceCode` and `phoneNumber` with each Gateway_Request, using the dialled Service_Code and a fixed Togolese mock number.
7. THE UssdSession SHALL send a `sessionId` that stays constant for the duration of one session and changes on each new dial.

### Requirement 7: Input history builder

**User Story:** As a developer, I want a pure function that builds the `text` field from the user's replies, so that the stateless protocol is implemented in one tested place.

#### Acceptance Criteria

1. THE History_Builder SHALL return the empty string WHEN the Replies list is empty.
2. THE History_Builder SHALL return the Replies joined with `*` and without any leading or trailing `*`, WHEN the Replies list is non-empty.
3. FOR ALL lists of reply strings that contain no `*` character, THE History_Builder output SHALL equal `replies.join("*")` (join property).
4. FOR ALL lists of reply strings that contain no `*` character, splitting the History_Builder output on `*` SHALL return the original list WHEN the list has at least one element (round-trip property).
5. FOR ALL non-empty lists of reply strings, THE History_Builder output length SHALL equal the sum of the reply lengths plus the count of replies minus 1 (length invariant).
6. FOR ALL Replies lists and any reply `r`, THE History_Builder output for `[...replies, r]` SHALL begin with the History_Builder output for `replies` (prefix property).
7. THE History_Builder SHALL be a pure function with no browser, DOM, or network dependency.
8. THE History_Builder SHALL NOT include the Service_Code in its output.

### Requirement 8: Session reply flow

**User Story:** As a user, I want to type a reply and press Call or Enter, so that I can navigate the menus.

#### Acceptance Criteria

1. WHEN the Gateway_Response is `CON`, THE Simulator SHALL display the response body and enter the Session_State.
2. WHILE the Simulator is in the Session_State, THE UssdSession SHALL append each pressed digit, `*`, or `#` to the current reply buffer and display the reply buffer below the response text.
3. WHILE the Simulator is in the Session_State, WHEN the user presses Call or Enter, THE Session_Hook SHALL append the reply buffer to the Replies, compute `text` with the History_Builder, and send a Gateway_Request with that `text`.
4. WHEN the dial was `*369*0#`, THE Session_Hook SHALL seed the Replies with `"0"` so that every subsequent `text` begins with `0`.
5. FOR ALL sequences of replies sent in one session, THE `text` sent in each Gateway_Request SHALL equal the History_Builder output for the Replies at that step.
6. WHILE the Simulator is in the Session_State, WHEN the user presses End or Escape, THE Session_Hook SHALL discard the Replies and return to the Idle_State without sending a request.
7. WHILE the Simulator is in the Session_State and the reply buffer is empty, WHEN the user presses Call or Enter, THE UssdSession SHALL send no request.
8. WHILE the Simulator is in the Session_State, WHEN the user presses a Keypad key `*`, THE UssdSession SHALL treat `*` as a literal reply character and the History_Builder SHALL receive it unchanged.
9. WHILE the Simulator is in the Loading_State, THE UssdSession SHALL ignore Call, Enter, and character input and SHALL display the French text `Patientez...`.

### Requirement 9: Session termination

**User Story:** As a user, I want the final message to stay visible after the session ends, so that I can read it before returning to the dial screen.

#### Acceptance Criteria

1. WHEN the Gateway_Response is `END`, THE Simulator SHALL display the response body and enter the End_State.
2. WHILE the Simulator is in the End_State, WHEN the user presses any Keypad key or any PC keyboard key, THE Simulator SHALL clear the Replies and Dial_Buffer and return to the Idle_State.
3. WHILE the Simulator is in the End_State, THE Simulator SHALL send no Gateway_Request.
4. WHEN the Simulator returns to the Idle_State from the End_State, THE Simulator SHALL begin a new session with a new `sessionId` on the next dial.

### Requirement 10: Network and protocol error handling

**User Story:** As a user, I want a clear French message when the network call fails, so that the simulator never freezes.

#### Acceptance Criteria

1. IF a Gateway_Request fails at the network level or returns a non-2xx status, THEN THE Session_Hook SHALL display the French message `Erreur réseau. Réessayez.` and enter the End_State.
2. IF the response body does not begin with `CON ` or `END `, THEN THE Session_Hook SHALL display the French message `Réponse invalide.` and enter the End_State.
3. THE Simulator SHALL parse a Gateway_Response by splitting the type prefix from the body and SHALL NOT interpret the body to decide any menu logic.
4. THE Simulator SHALL contain no menu text, routing decision, or validation rule for transfers, balances, bus routes, or pharmacies.

### Requirement 11: Long-response display

**User Story:** As a user, I want to read responses up to 182 characters on a small screen, so that no text is cut off.

#### Acceptance Criteria

1. THE LcdScreen SHALL provide a text area of 20 columns by 10 lines for the response body (computed worst case among the Core's menu-flow responses, see criteria 8-9), plus one additional line for the reply buffer or Dial_Buffer.
2. THE LcdScreen SHALL display the body of every Gateway_Response that the Core can return for its menu flows (including invalid inputs, insufficient balance, cancellation, confirmation, every bus route, every pharmacy city, and the AI stub) on a single screen without paging and without scrolling. The LcdScreen SHALL NOT display the `CON ` or `END ` prefix.
3. WHEN a line of the response body is longer than 20 characters, THE LcdScreen SHALL wrap that line onto following lines.
4. THE LcdScreen SHALL preserve the line breaks present in the response body.
5. THE LcdScreen SHALL truncate no characters of the response body.
6. FOR ALL response bodies, THE Wrapped_Text SHALL contain no line longer than 20 characters (wrap-width invariant).
7. FOR ALL response bodies, removing the line breaks and spaces from the Wrapped_Text SHALL produce the same string as removing the line breaks and spaces from the original body (content-preservation property).
8. A Vitest test SHALL enumerate every Core response reachable from the menu flows by walking the menu tree with the real `handleUssd` (valid choices, invalid choices, over-deep inputs, invalid numbers and amounts, insufficient balance, cancel, confirm, every bus route, every pharmacy city), apply the same wrap function the LcdScreen uses, and assert that each Wrapped_Text has at most 20 columns and at most 10 lines.
9. THE grid size of 20 columns by 10 lines was computed from the real Core responses (worst case: the 5-line main menu, `1. Solde\n2. Envoyer\n3. Horaires bus\n4. Pharmacies\n0. Assistant IA`, which wraps to 5 lines of at most 20 columns); the enumeration test of criterion 8 SHALL fail if a future Core change exceeds the grid.
### Requirement 12: PC keyboard support

**User Story:** As a user, I want to use my computer keyboard, so that I can operate the phone without clicking each key.

#### Acceptance Criteria

1. WHEN the user presses a key `0`-`9`, `*`, or `#` on the PC keyboard, THE Simulator SHALL handle the key identically to pressing the matching Keypad key.
2. WHEN the user presses Enter on the PC keyboard, THE Simulator SHALL handle the key identically to pressing Call.
3. WHEN the user presses Escape on the PC keyboard, THE Simulator SHALL handle the key identically to pressing End.
4. WHEN the user presses Backspace on the PC keyboard while the Dial_Buffer or reply buffer is non-empty, THE Simulator SHALL remove the last character of that buffer.
5. WHEN the user presses a PC keyboard key that is not listed in this requirement, THE Simulator SHALL leave the Simulator state unchanged, except in the End_State where Requirement 9, criterion 2 applies.
6. WHILE a modifier key (Ctrl, Alt, Meta) is held, THE Simulator SHALL ignore the key press so that browser shortcuts keep working.
7. WHEN a Keypad key is pressed, THE Keypad SHALL show a pressed visual state for the duration of the press.

### Requirement 13: Full transfer flow from the browser

**User Story:** As a user, I want to send money through the simulator, so that I can see a full confirmed transfer end to end.

#### Acceptance Criteria

1. WHEN the user dials `*369#` and presses Call, THE Simulator SHALL display the main menu returned by the Core.
2. WHEN the user replies `2`, THE Session_Hook SHALL send `text` equal to `"2"` and THE Simulator SHALL display the recipient prompt returned by the Core.
3. WHEN the user then replies `70123456`, THE Session_Hook SHALL send `text` equal to `"2*70123456"` and THE Simulator SHALL display the amount prompt returned by the Core.
4. WHEN the user then replies `5000`, THE Session_Hook SHALL send `text` equal to `"2*70123456*5000"` and THE Simulator SHALL display the confirmation prompt returned by the Core.
5. WHEN the user then replies `1`, THE Session_Hook SHALL send `text` equal to `"2*70123456*5000*1"`, THE Simulator SHALL display the transfer success message returned by the Core, and THE Simulator SHALL enter the End_State.
6. WHEN the user replies `2` at the confirmation prompt, THE Session_Hook SHALL send `text` equal to `"2*70123456*5000*2"`, THE Simulator SHALL display the cancellation message returned by the Core, and THE Simulator SHALL enter the End_State.
7. WHEN the transfer flow reaches the End_State and the user presses any key, THE Simulator SHALL return to the Idle_State.
8. THE transfer flow test SHALL be a Vitest integration test that calls the API handler in-process with the real Core, replaying the replies of criteria 1 to 6 through the History_Builder, and SHALL NOT mock the Core. THE transfer flow test SHALL use no browser automation tool, including Playwright.

### Requirement 14: AI stub flow from the browser

**User Story:** As a user, I want to dial `*369*0#`, so that I can see the reserved AI entry point.

#### Acceptance Criteria

1. WHEN the user dials `*369*0#` and presses Call, THE Session_Hook SHALL send `text` equal to `"0"` and THE Simulator SHALL display the free-text prompt returned by the Core.
2. WHEN the user replies with text at the AI prompt, THE Session_Hook SHALL send `text` equal to `"0*<reply>"` and THE Simulator SHALL display the response returned by the Core and enter the End_State.
3. WHILE the Simulator is in the Session_State and the dialled Service_Code is `*369*0#`, THE Simulator SHALL accept free-text characters entered through the PC keyboard in addition to digits, `*`, and `#`. The Simulator SHALL determine free-text mode from the dialled Service_Code only and SHALL NOT read the response body to make that decision.

### Requirement 15: Judge help panel

**User Story:** As a hackathon judge, I want an English help panel next to the phone with one-click demos, so that I can understand and try the simulator without reading documentation.

#### Acceptance Criteria

1. THE Simulator SHALL render the Help_Panel next to the PhoneShell and outside the LcdScreen.
2. THE Help_Panel SHALL be written in English. Requirement 4, criterion 6 (French only) applies to the LcdScreen only and SHALL NOT apply to the Help_Panel.
3. THE Help_Panel SHALL explain how to dial: type `*369#`, then press Call or Enter.
4. THE Help_Panel SHALL display the note "USSD menus are in French, as used daily in Togo".
5. THE Help_Panel SHALL render four Demo_Buttons labelled "Check balance", "Send money", "Bus to Kara", and "AI mode".
6. WHEN the user clicks the "Check balance" Demo_Button, THE Simulator SHALL run the Demo_Script that dials `*369#` and then replies `1`.
7. WHEN the user clicks the "Send money" Demo_Button, THE Simulator SHALL run the Demo_Script that dials `*369#` and then replies `2`, `70123456`, `5000`, and `1`.
8. WHEN the user clicks the "Bus to Kara" Demo_Button, THE Simulator SHALL run the Demo_Script that dials `*369#` and then replies `3` and `1`.
9. WHEN the user clicks the "AI mode" Demo_Button, THE Simulator SHALL run the Demo_Script that dials `*369*0#`.
10. WHEN a Demo_Script runs, THE Simulator SHALL apply each step as a simulated key press through the same input path as Keypad presses, followed by a simulated Call press, so that the Gateway_Requests sent equal those of a manual session.
11. WHEN a Demo_Button is clicked while a session is open, THE Simulator SHALL discard that session and return to the Idle_State before the Demo_Script starts.
12. WHILE a Demo_Script is running, THE Simulator SHALL ignore Demo_Button clicks.

### Requirement 16: Mobile support

**User Story:** As a user on a phone, I want the simulator to fit my screen and respond to taps, so that I can use it on a mobile browser.

#### Acceptance Criteria

1. WHILE the viewport is a Mobile_Viewport, THE PhoneShell SHALL fill the viewport width and height.
2. WHILE the viewport is a Mobile_Viewport, THE Keypad SHALL render each key as a touch target of at least 44 by 44 CSS pixels.
3. WHEN the user taps a Keypad key or a Demo_Button, THE Simulator SHALL handle the tap identically to a click.
4. WHILE the viewport is a Mobile_Viewport, THE LcdScreen SHALL keep the 20-column by 10-line text area of Requirement 11.
### Requirement 17: Build, test, and dependency constraints

**User Story:** As a maintainer, I want the simulator layers to respect the repository rules, so that CI stays green and the Core stays pure.

#### Acceptance Criteria

1. THE Simulator and THE API SHALL import `UssdRequest`, `UssdResponse`, and `handleUssd` from the Core and SHALL NOT redefine them.
2. THE `/web` project SHALL compile with TypeScript strict mode and no type errors.
3. THE `/api` project SHALL compile with TypeScript strict mode and no type errors.
4. THE `pnpm test` command SHALL run the History_Builder property tests, the line-wrapping property tests, the Request_Parser tests, the API response tests, the transfer flow integration test, and the LCD grid enumeration test, in addition to the Core tests.
5. THE repository SHALL add no database client and no authentication library.
6. IF any test fails, THEN THE CI pipeline SHALL block deployment.
