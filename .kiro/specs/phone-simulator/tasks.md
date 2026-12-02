# Implementation Plan: phone-simulator

## Overview

Implementation is in TypeScript (strict mode), matching the design. The order is: workspace scaffolding, the shared pure API libraries and the `/api/ussd` handler, the Vite dev middleware, the pure web libraries and `useUssdSession` hook, the React components, the help panel, mobile styling, the integration and LCD grid enumeration tests, and finally the CI and scripts.

Neither `/api` nor `/web` may contain menu text, routing or validation. Every response comes from `handleUssd` in `packages/ussd-core`. Shared types (`UssdRequest`, `UssdResponse`) are imported from the Core and never redefined.

## Tasks

- [ ] 1. Scaffold the `api` and `web` workspace packages
  - Add `api` and `web` to `pnpm-workspace.yaml`
  - Create `api/package.json`, `api/tsconfig.json` and `web/package.json`, `web/tsconfig.json`, both extending `tsconfig.base.json` in strict mode and depending on `ussd-core` through the workspace
  - Add dev dependencies: `vitest`, `fast-check`, and for `web` also `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`
  - Create `web/index.html`, `web/vite.config.ts` (React plugin and Vitest jsdom environment) and `api/vitest.config.ts`
  - Add `test`, `build` and `lint` (`tsc --noEmit`) scripts to each package
  - Add `vercel.json` routing `/api/*` to the serverless function
  - Add no database client and no auth library
  - _Requirements: 17.1, 17.2, 17.3, 17.5_

- [ ] 2. Implement the shared API pure libraries
  - [ ] 2.1 Implement `api/parse-request.ts` (Request_Parser)
    - Export `GatewayFields` and `parseGatewayRequest(contentType, rawBody)` returning `GatewayFields | 'unsupported-content-type' | 'malformed'`
    - Form body is parsed with `URLSearchParams`, JSON body with `JSON.parse`. A missing `text` becomes `""`. The function never throws
    - _Requirements: 1.1, 1.2, 1.3, 1.6, 1.7_

  - [ ] 2.2 Implement `api/respond-format.ts`
    - Export `formatGatewayResponse(result: UssdResponse)` returning status 200, header `Content-Type: text/plain; charset=utf-8` and body `` `${type} ${body}` ``
    - Import `UssdResponse` from `ussd-core`
    - _Requirements: 2.2, 2.6, 17.1_

  - [ ]* 2.3 Write property test for form/JSON parse equivalence
    - **Property 1: Form/JSON parse equivalence**
    - File `api/tests/parse-request.equivalence.property.test.ts`
    - **Validates: Requirements 1.4**

  - [ ]* 2.4 Write property test for form field extraction
    - **Property 2: Form parsing extracts fields faithfully**
    - File `api/tests/parse-request.form.property.test.ts`
    - **Validates: Requirements 1.1**

  - [ ]* 2.5 Write property test for JSON field extraction
    - **Property 3: JSON parsing extracts fields faithfully**
    - File `api/tests/parse-request.json.property.test.ts`
    - **Validates: Requirements 1.2**

  - [ ]* 2.6 Write unit tests for the Request_Parser
    - Missing `text` gives `""`, malformed JSON gives `'malformed'`, an unsupported content type gives `'unsupported-content-type'`
    - File `api/tests/parse-request.test.ts`
    - _Requirements: 1.3, 1.6, 1.7_

- [ ] 3. Implement the `/api/ussd` handler
  - [ ] 3.1 Implement `api/ussd.ts`
    - Reject non-POST with 405 and `Allow: POST`
    - Map `'malformed'` to 400 and `'unsupported-content-type'` to 415, both with the `text/plain` body `END Requête invalide.`
    - Call `handleUssd({ text })` with `text` only, and send the output of `formatGatewayResponse`. Store no state
    - Fix the handler sketch in the design, which has a redundant ternary on `parsed === null`: branch on the tagged string results instead
    - _Requirements: 1.5, 1.6, 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [ ]* 3.2 Write property test for API delegation
    - **Property 4: API delegation**
    - Call the handler in-process with the real Core for arbitrary `text`. Assert status 200, the content-type header, a body equal to `` `${r.type} ${r.body}` `` and a length of at most 182
    - File `api/tests/ussd-handler.property.test.ts`
    - **Validates: Requirements 2.2, 2.3, 2.5**

  - [ ]* 3.3 Write unit tests for the handler
    - 405 with the `Allow` header, `handleUssd` receiving `{ text }` only, and no menu or routing strings in `api/`
    - File `api/tests/ussd.test.ts`
    - _Requirements: 1.5, 2.1, 2.6_

- [ ] 4. Implement the Vite dev middleware
  - [ ] 4.1 Implement `web/vite-plugin-ussd-dev.ts` and register it in `web/vite.config.ts`
    - Intercept `POST /api/ussd` and reuse `parseGatewayRequest`, `handleUssd` and `formatGatewayResponse` in-process, importing them from `api/`
    - Return the same status and headers as the API for non-POST, 400 and 415 cases
    - Require no Vercel CLI and no environment variables
    - _Requirements: 3.1, 3.2, 3.3, 3.5_

  - [ ]* 4.2 Write unit tests for the dev middleware
    - Representative POSTs (form and JSON) plus a GET, asserting the same output as `api/ussd.ts`
    - File `web/tests/dev-middleware.test.ts`
    - _Requirements: 3.1, 3.2, 3.3, 3.5_

- [ ] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement the pure web libraries
  - [ ] 6.1 Implement `web/src/lib/history-builder.ts`
    - Export `historyBuilder(replies: readonly string[]): string` as `replies.join('*')`, with no DOM or network dependency
    - _Requirements: 7.1, 7.2, 7.7, 7.8_

  - [ ] 6.2 Implement `web/src/lib/wrap.ts`
    - Export `wrap(body: string, width: number): string[]`. It splits on `\n` and hard-wraps every `width` characters. Empty lines are preserved and no characters are dropped
    - _Requirements: 11.3, 11.4, 11.5_

  - [ ]* 6.3 Write property test for the History_Builder join
    - **Property 5: History_Builder join (no `*` in replies)**
    - File `web/tests/history-builder.join.property.test.ts`
    - **Validates: Requirements 7.2, 7.3**

  - [ ]* 6.4 Write property test for the History_Builder round trip
    - **Property 6: History_Builder round trip (no `*` in replies)**
    - File `web/tests/history-builder.roundtrip.property.test.ts`
    - **Validates: Requirements 7.4**

  - [ ]* 6.5 Write property test for the History_Builder length invariant
    - **Property 7: History_Builder length invariant**
    - File `web/tests/history-builder.length.property.test.ts`
    - **Validates: Requirements 7.5**

  - [ ]* 6.6 Write property test for the History_Builder prefix property
    - **Property 8: History_Builder prefix property**
    - File `web/tests/history-builder.prefix.property.test.ts`
    - **Validates: Requirements 7.6**

  - [ ]* 6.7 Write property test for the wrap-width invariant
    - **Property 14: Wrap-width invariant**
    - File `web/tests/wrap.width.property.test.ts`
    - **Validates: Requirements 11.3, 11.6**

  - [ ]* 6.8 Write property test for wrap content preservation
    - **Property 15: Wrap content preservation**
    - File `web/tests/wrap.content.property.test.ts`
    - **Validates: Requirements 11.4, 11.5, 11.7**

- [ ] 7. Implement the session hook
  - [ ] 7.1 Implement `web/src/hooks/useUssdSession.ts` (Session_Hook)
    - State: `phase`, `dialBuffer`, `replyBuffer`, `replies`, `serviceCode`, `sessionId`, `lastBody`
    - Handlers for digit/`*`/`#` input, Call/Enter, End/Escape, Backspace and any-key in the End_State
    - Dial `*369#` sends `text=""`. Dial `*369*0#` seeds `replies=['0']` and sends `"0"`. Any other buffer shows `Code MMI invalide.`
    - Send `serviceCode`, a fixed Togolese mock `phoneNumber` and a `sessionId` that is new on each dial
    - Build `text` only through `historyBuilder`. Split the `CON `/`END ` prefix without inspecting the body
    - Network failure or non-2xx shows `Erreur réseau. Réessayez.`. A body without a prefix shows `Réponse invalide.`. Both enter the End_State
    - Show `Patientez...` and ignore input in the Loading_State. Ignore Call on an empty reply buffer
    - Accept free-text characters only when the dialled `serviceCode` is `*369*0#`
    - Import `UssdResponse` types from `ussd-core`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 9.1, 9.2, 9.3, 9.4, 10.1, 10.2, 10.3, 10.4, 14.3_

  - [ ]* 7.2 Write property test for dial-buffer append
    - **Property 9: Dial-buffer append**
    - Use `renderHook`. File `web/tests/dial-buffer.property.test.ts`
    - **Validates: Requirements 6.1**

  - [ ]* 7.3 Write property test for reply-buffer append
    - **Property 10: Reply-buffer append**
    - File `web/tests/reply-buffer.property.test.ts`
    - **Validates: Requirements 8.2, 8.8**

  - [ ]* 7.4 Write property test for the sent `text` at every step
    - **Property 11: Sent `text` matches History_Builder at every step**
    - Mock `fetch` and capture the `text` of each call, including the `'0'` seed for the AI dial. File `web/tests/session-text.property.test.ts`
    - **Validates: Requirements 8.3, 8.4, 8.5**

  - [ ]* 7.5 Write property test for network and non-2xx failures
    - **Property 12: Network/non-2xx failure handling**
    - File `web/tests/network-errors.property.test.ts`
    - **Validates: Requirements 10.1**

  - [ ]* 7.6 Write property test for invalid response prefix
    - **Property 13: Invalid response prefix handling**
    - File `web/tests/invalid-prefix.property.test.ts`
    - **Validates: Requirements 10.2**

  - [ ]* 7.7 Write unit tests for hook flows
    - `dial-flow.test.ts`: End/Escape clears the buffer, valid and invalid codes, request fields, new `sessionId` per dial
    - `session-flow.test.ts`: CON display, End discards without a request, empty-buffer no-op, `Patientez...`
    - `end-state.test.ts`: END display, any key returns to idle, no request in the End_State
    - `ai-free-text.test.ts`: free text is gated on the dialled service code, not on the body
    - _Requirements: 6.2, 6.5, 6.6, 6.7, 8.1, 8.6, 8.7, 8.9, 9.1, 9.2, 9.3, 9.4, 14.3_

- [ ] 8. Implement the phone components
  - [ ] 8.1 Create `web/src/styles/phone.css`
    - Plain CSS, used consistently. Tokens: body `#0f0f0f`, screen `#1a2e1a`, text `#39ff14`, monospace font
    - Styles for the shell, LCD grid (20 columns by 10 lines plus one input line), keypad and boot screen
    - Only the cursor blink and boot glitch animations. No shadows or gradients
    - _Requirements: 4.1, 4.3, 4.5, 11.1_

  - [ ] 8.2 Implement `web/src/components/Keypad.tsx`
    - Keys `0`-`9`, `*`, `#`, Call and End, with a pressed visual state
    - _Requirements: 4.2, 12.7_

  - [ ] 8.3 Implement `web/src/components/LcdScreen.tsx`
    - Call `wrap(body, 20)` and render up to 10 lines, with no `CON `/`END ` prefix
    - One extra line for the dial/reply buffer and a blinking cursor
    - _Requirements: 4.3, 4.4, 11.1, 11.2, 11.3, 11.4, 11.5_

  - [ ] 8.4 Implement `web/src/components/BootScreen.tsx`
    - Render `LINK RESTORED` with a glitch effect and auto-dismiss in under 3 seconds
    - _Requirements: 5.1, 5.5_

  - [ ] 8.5 Implement `web/src/components/UssdSession.tsx`
    - Wire `useUssdSession` to Keypad and LcdScreen
    - Ignore all input during boot
    - Attach a `keydown` listener: `0`-`9`, `*`, `#` as keys, Enter as Call, Escape as End, Backspace as delete
    - Allow free-text characters only in AI mode (dialled `*369*0#`). Ignore other keys and any key with Ctrl, Alt or Meta held
    - Render the boot screen once per page load
    - _Requirements: 5.2, 5.3, 5.4, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 14.3_

  - [ ]* 8.6 Write unit tests for the Keypad
    - Renders all 14 keys and shows the pressed state
    - File `web/tests/keypad-press-state.test.ts`
    - _Requirements: 4.2, 12.6, 12.7_

  - [ ]* 8.7 Write unit tests for the boot screen
    - Renders `LINK RESTORED`, ignores input while booting, reaches idle within 3 seconds and does not render again
    - File `web/tests/boot-screen.test.ts`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ] 8.8 Implement `PhoneShell.tsx`, `web/src/App.tsx` and `web/src/main.tsx`
    - `PhoneShell` renders the phone body around `UssdSession`. The simulator calls the relative path `/api/ussd`
    - _Requirements: 3.4, 4.1_

  - [ ]* 8.9 Write property test for keyboard and Keypad equivalence
    - **Property 16: PC keyboard / Keypad equivalence**
    - File `web/tests/keyboard-equivalence.property.test.ts`
    - **Validates: Requirements 12.1, 12.2, 12.3**

  - [ ]* 8.10 Write property test for Backspace
    - **Property 17: Backspace removes the last character**
    - File `web/tests/backspace.property.test.ts`
    - **Validates: Requirements 12.4**

  - [ ]* 8.11 Write property test for unhandled keys
    - **Property 18: Unhandled keys are no-ops**
    - File `web/tests/unhandled-keys.property.test.ts`
    - **Validates: Requirements 12.5**

- [ ] 9. Implement the help panel and demo scripts
  - [ ] 9.1 Implement `web/src/lib/demo-scripts.ts` and `web/src/components/HelpPanel.tsx`
    - English copy: how to dial `*369#`, and the note "USSD menus are in French, as used daily in Togo"
    - Four Demo_Buttons: "Check balance", "Send money", "Bus to Kara", "AI mode"
    - Fixed scripts:
      - `*369#` then `1`
      - `*369#` then `2`, `70123456`, `5000`, `1`
      - `*369#` then `3`, `1`
      - `*369*0#`
    - Panel styles go in `web/src/styles/help-panel.css`
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9_

  - [ ] 9.2 Wire the help panel into `UssdSession.tsx` and `PhoneShell.tsx`
    - Render the panel beside the phone and outside the LCD
    - A demo click discards any open session, returns to idle, then replays each step through the same key path as Keypad presses followed by Call
    - Ignore Demo_Button clicks while a script runs
    - _Requirements: 15.1, 15.10, 15.11, 15.12_

  - [ ]* 9.3 Write unit tests for the help panel
    - English copy, four buttons, the exact key sequence of each script, session discard before the script, and clicks ignored while running
    - File `web/tests/help-panel.test.ts`
    - _Requirements: 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12_

- [ ] 10. Add mobile support
  - [ ] 10.1 Add Mobile_Viewport styles to `web/src/styles/phone.css`
    - Under 600px: the shell fills the viewport and each key is at least 44 by 44 CSS pixels
    - Tap handling is identical to click. The 20 by 10 LCD grid is preserved
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

  - [ ]* 10.2 Write styling unit tests
    - Colour tokens, font, no shadow, gradient or extra animation, 44px touch targets, grid constants on mobile
    - File `web/tests/styling.test.ts`
    - _Requirements: 4.1, 4.3, 4.5, 16.1, 16.2, 16.4_

- [ ] 11. Add integration and enumeration tests
  - [ ] 11.1 Write the in-process transfer flow integration test
    - Vitest only, no Playwright or other browser automation, and no mocking of the Core
    - Call the real `api/ussd.ts` handler with `text` values produced by `historyBuilder`
    - Confirm branch: `""` (main menu), `"2"`, `"2*70123456"`, `"2*70123456*5000"`, `"2*70123456*5000*1"` (success, END)
    - Cancel branch: `"2*70123456*5000*2"` (cancellation, END)
    - Assert the CON/END type of each step, and that END leads to idle in the session hook
    - File `web/tests/transfer-flow.integration.test.ts`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8_

  - [ ] 11.2 Write the AI stub flow integration test
    - Dial `*369*0#` gives `text="0"` and the free-text prompt. Reply gives `"0*<reply>"` and an END response
    - Use the real Core through the API handler
    - File `web/tests/ai-stub-flow.integration.test.ts`
    - _Requirements: 14.1, 14.2_

  - [ ] 11.3 Write the LCD grid enumeration test
    - Walk every reachable Core text with the real `handleUssd`: main menu, balance, invalid root option, all transfer branches (invalid number, invalid or zero amount, insufficient balance, confirm, cancel, over-depth), every bus route and an invalid one, every pharmacy city and an invalid one, and the AI stub
    - Apply `wrap(body, 20)` and assert at most 20 columns and at most 10 lines for each
    - Read bus and pharmacy options from the Core data files so a future Core change breaks the test
    - File `web/tests/lcd-grid.test.ts`
    - _Requirements: 11.2, 11.6, 11.8, 11.9_

- [ ] 12. Add CI and scripts
  - [ ] 12.1 Update the root `package.json`, `.github/workflows/ci.yml` and add a manifest check script
    - Scripts: `dev` (Vite dev server with the dev middleware, no Vercel CLI), `test` (`vitest run` across `packages/ussd-core`, `api` and `web`), `test:watch`, `build` (`vite build` plus `tsc` for `api`), `lint` (eslint plus `tsc --noEmit`)
    - Add `scripts/check-manifests.mjs`, which fails if any `package.json` lists a database client or an auth library
    - CI runs the manifest check, lint, build and `pnpm test`, and a failure blocks deploy
    - _Requirements: 3.1, 17.2, 17.3, 17.4, 17.5, 17.6_

  - [ ]* 12.2 Write the manifest check test
    - Verify the script passes on the current workspace and fails on a fixture with a forbidden dependency
    - File `scripts/check-manifests.test.ts`
    - _Requirements: 17.5_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Each property test sits in its own file so that tasks within one wave never write to the same file
- Property tests run at least 100 iterations and carry a comment such as `// Feature: phone-simulator, Property 5: History_Builder join`
- The integration tests call the API handler in-process against the real Core. No browser automation tool is used
- Unit tests validate specific examples and edge cases. Property tests validate universal properties

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3", "2.4", "2.5", "2.6", "3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "4.1"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1", "6.2"] },
    { "id": 7, "tasks": ["6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "7.1"] },
    { "id": 8, "tasks": ["7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "8.1"] },
    { "id": 9, "tasks": ["8.2", "8.3", "8.4", "9.1"] },
    { "id": 10, "tasks": ["8.5", "8.6", "8.7"] },
    { "id": 11, "tasks": ["8.8", "8.9", "8.10", "8.11"] },
    { "id": 12, "tasks": ["9.2"] },
    { "id": 13, "tasks": ["9.3", "10.1"] },
    { "id": 14, "tasks": ["10.2"] },
    { "id": 15, "tasks": ["11.1", "11.2", "11.3"] },
    { "id": 16, "tasks": ["12.1"] },
    { "id": 17, "tasks": ["12.2"] },
    { "id": 18, "tasks": ["13"] }
  ]
}
```
