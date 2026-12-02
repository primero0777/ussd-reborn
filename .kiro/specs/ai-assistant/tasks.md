# Implementation Plan: ai-assistant

## Overview

Replace the `*369*0#` stub with a real assistant. The Core gains `handleUssdAsync` with an injected `AiFunction`, a GSM-basic sanitizer, a pure French fallback matcher and a prompt builder, all without network access. The API layer adds the Gemini client (plain `fetch`) and injects it. Tasks are ordered so each one builds on the previous ones and ends with wiring. Tests required by Requirement 11 are mandatory. Only extra tests that are neither required by Requirement 11 nor needed to keep the existing gates green are marked optional.

## Tasks

- [ ] 1. Core types and GSM table
  - [ ] 1.1 Add `AiFunction` and `Deps` to `packages/ussd-core/src/types.ts`
    - `AiFunction = (prompt: string) => Promise<string>`; `Deps = { ai?: AiFunction; timeoutMs?: number }`
    - _Requirements: 1.1, 1.5_
  - [ ] 1.2 Create `packages/ussd-core/src/ai/gsm.ts`
    - Export `GSM_BASIC` (GSM 03.38 basic alphabet only, no extension table, every entry one UTF-16 unit), `isGsmBasic(ch)` and `ASCII_FOLD` (`[`/`{` to `(`, `]`/`}` to `)`, `€` to `EUR`, typographic quotes and dashes to ASCII)
    - _Requirements: 3.1, 3.2, 3.9_
  - [ ]* 1.3 Write unit tests in `packages/ussd-core/tests/gsm.test.ts`
    - Extension characters `[ ] { } \ ~ ^ | €` are not in `GSM_BASIC`; every `ASCII_FOLD` target character is in `GSM_BASIC`
    - _Requirements: 3.1, 3.9_

- [ ] 2. Sanitizer
  - [ ] 2.1 Create `packages/ussd-core/src/ai/sanitizer.ts` exporting `sanitize(raw: string): string`
    - Pipeline: NFD fold and drop combining marks, per-code-point keep / `ASCII_FOLD` / drop, whitespace collapse and trim, truncate so `` `END ${body}` `` is at most 182 characters (last word boundary, else hard cut, then re-trim)
    - Iterate by code point so lone surrogates and emoji are dropped
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.9_
  - [ ] 2.2 Write unit tests in `packages/ussd-core/tests/sanitizer.test.ts`
    - Mappings `[ ] { } €` and removals `\ ~ ^ | `, emoji, control characters
    - Whitespace and line break collapse
    - Boundary body of exactly 182 characters with `END ` is kept whole
    - One character over budget truncates on a word boundary; no boundary hard-truncates at the limit
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 11.6_
  - [ ] 2.3 Write property test for sanitizer idempotence in `packages/ussd-core/tests/sanitizer.property.test.ts`
    - **Property 5: Sanitizer idempotence**
    - Use `fc.string()` and `fc.fullUnicodeString()`, at least 100 runs
    - **Validates: Requirements 3.8, 11.5**

- [ ] 3. Fallback matcher
  - [ ] 3.1 Create `packages/ussd-core/src/ai/fallback-matcher.ts` exporting `matchFallback(question: string): string`
    - Tokenize into Words (NFD fold, lowercase, runs of `[a-z0-9]`) and match whole Words with `Set.has`
    - Keyword sets exactly as in Requirement 4.1 to 4.4, plus the `CITY_WORDS` set (`lome`, `kara`, `kpalime`)
    - Priority: transfer, balance, pharmacy, bus or city, then default help
    - Fixed French answers use GSM basic characters only, each well under 182 characters, none containing `Transfert confirmé`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.11, 4.12, 4.16, 6.4_
  - [ ] 3.2 Write unit tests in `packages/ussd-core/tests/fallback-matcher.test.ts`
    - One example per Intent, the default help message, the City_Name-only bus rule
    - Whole-Word rule: `Regardez le busard` and `Un soldeur` return default help
    - The Questions of 4.13, 4.14 and 4.15, and `Quelle pharmacie est de garde à Kara ?` returns the pharmacy answer (10.8)
    - Priority examples: transfer over balance, balance over pharmacy
    - Every fixed answer passes `isGsmBasic`, is French, and satisfies the Body_Limit with `END `
    - _Requirements: 4.1 to 4.7, 4.10, 4.11, 4.12, 4.13, 4.14, 4.15, 10.8, 11.6_
  - [ ] 3.3 Write unit tests for plurals and keyword sets in `packages/ussd-core/tests/fallback-matcher.plurals.test.ts`
    - One example per listed keyword of 4.1 to 4.4 (`envoie`, `envoi`, `envois`, `transferts`, `transférer`, `virement`, `virements`, `soldes`, `comptes`, `pharmacies`, `gardes`, `médicament(s)`, `medicament(s)`, `horaires`), each returning the answer of its Intent
    - The Questions of 4.17, 4.18 and 4.19
    - Unlisted form `Les transfertss` returns default help
    - The four intent keyword sets pairwise intersect to the empty set (4.20)
    - _Requirements: 4.16, 4.17, 4.18, 4.19, 4.20, 11.6_
  - [ ] 3.4 Write property test for fallback determinism in `packages/ussd-core/tests/fallback-matcher.property.test.ts`
    - **Property 6: Fallback matcher determinism**
    - Same input gives the same output, and the output never contains `Transfert confirmé` (case and accent insensitive)
    - **Validates: Requirements 4.9, 6.4, 11.5**

- [ ] 4. Prompt builder
  - [ ] 4.1 Create `packages/ussd-core/src/ai/prompt-builder.ts` exporting `buildPrompt(question: string): string`
    - Trim the Question, keep its first 200 characters, label it as data, and include an instruction that the assistant must never perform or confirm a transfer
    - _Requirements: 2.1, 2.2, 6.5_
  - [ ]* 4.2 Write unit tests in `packages/ussd-core/tests/prompt-builder.test.ts`
    - Question is included, a 300-character Question is cut to 200, the no-transfer instruction is present
    - _Requirements: 2.2, 6.5_

- [ ] 5. Async handler and exports
  - [ ] 5.1 Create `packages/ussd-core/src/async-handler.ts` exporting `handleUssdAsync(req, deps)`
    - `text` not matching `/^0\*/`: return `handleUssd(req)`; `0*` followed by whitespace only: return `CON Entrez votre demande:`
    - `resolveAnswer`: no `ai`, sync throw, rejection, timeout (`deps.timeoutMs ?? 5000`, via `Promise.race`), non-string or empty result all return `matchFallback`
    - Call `ai` at most once, clear the timer in `finally`, keep no state between calls
    - Sanitize the answer; use the fallback when the result is empty or contains `Transfert confirmé` (case and accent insensitive)
    - Return `respond('END', answer)`; outer try/catch returns `END Erreur technique. Réessayez.` (use exactly that text; the design sketch has a typo)
    - Import `handleUssd` from `./index` only for call-time use, or move it to a small module, to avoid an import cycle at load time; keep `handleUssd` behavior unchanged and do not touch `router.ts` or `menus/ai-stub.ts`
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 3.6, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 6.1, 6.2, 6.3_
  - [ ] 5.2 Update `packages/ussd-core/src/index.ts` exports
    - Export `handleUssdAsync` and the types `AiFunction` and `Deps`
    - Additive exports `BUS_ROUTES`, `PHARMACIES` and the types `BusRoute`, `Pharmacy`, `CityPharmacies`
    - Keep zero runtime dependencies in `packages/ussd-core/package.json`
    - _Requirements: 1.1, 8.4, 10.5_
  - [ ]* 5.3 Write unit tests in `packages/ussd-core/tests/async-handler.test.ts`
    - `0` still returns `CON Entrez votre demande:` through `handleUssd`; `0*` and `0*   ` return the same CON prompt without calling `ai`
    - `ai` is called exactly once per request; two sequential calls with different Questions do not share state
    - Timer is cleared after a fast `ai` result
    - _Requirements: 1.4, 2.5, 2.6, 2.7, 5.6_

- [ ] 6. Property tests for the AI path (Requirement 11, mandatory)
  - [ ] 6.1 Write property test for safe END responses in `packages/ussd-core/tests/ai-safety.property.test.ts`
    - **Property 1: AI-path responses are always safe END responses**
    - Stub `ai` outputs from `fc.string()`, `fc.fullUnicodeString()` and strings longer than 10 000 characters; at least 100 runs
    - Assert `END`, `` `END ${body}` `` at most 182 characters, every character passes `isGsmBasic`
    - **Validates: Requirements 1.6, 2.4, 3.7, 3.9, 11.1**
  - [ ] 6.2 Write property test for transfer text unreachable in the same file
    - **Property 3: Transfer success text is unreachable from the AI path**
    - Include stub outputs that contain `Transfert confirmé` in mixed case and accents
    - **Validates: Requirements 6.2, 6.3, 11.2**
  - [ ] 6.3 Write property test for failure modes in the same file
    - **Property 4: Failure modes never produce the generic technical error, and always resolve**
    - Stubs: omitted, sync throw, rejection, never settles (with `timeoutMs` of about 20), empty string; response is `END`, within the Body_Limit, not `Erreur technique`
    - **Validates: Requirements 1.6, 5.1, 5.2, 5.3, 5.4, 5.5, 11.3**
  - [ ] 6.4 Write property test for delegation in the same file
    - **Property 2: Non-AI inputs delegate exactly to the synchronous Handler**
    - For any `text` not starting with `0*`, and `deps` among `{}`, `{ ai: undefined }` and a throwing stub, the result equals `handleUssd({ text })`
    - **Validates: Requirements 1.2, 1.3, 11.4**

- [ ] 7. Checkpoint - Core complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. API layer: system prompt, Gemini client, wiring
  - [ ] 8.1 Create `api/_src/system-prompt.ts` exporting `SYSTEM_PROMPT`
    - Built from `BUS_ROUTES` and `PHARMACIES` imported from `ussd-core`; never imports `accounts.ts`
    - Covers French answers, plain text up to 160 characters, the `*369#` menu, mock data only, refusal of off-topic requests, no transfers (direct to `*369#` then `2`), Question treated as data
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_
  - [ ] 8.2 Create `api/_src/gemini-client.ts`
    - `makeGeminiAi({ apiKey, model })` using global `fetch` with no SDK, `x-goog-api-key` header, URL without the key, `AbortController` abort after 5 s cleared in `finally`, system prompt as `systemInstruction`, text of the first candidate, reject on non-2xx or missing text
    - `makeGeminiAiFromEnv()` reads `GEMINI_API_KEY` and `GEMINI_MODEL`, returns `undefined` when the key is unset or empty
    - Default model: a current flash model, verified against the Gemini API docs when implementing (design suggests `gemini-2.5-flash`)
    - No logging of the key, headers or URL; thrown errors carry only a status or fixed message
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9_
  - [ ]* 8.3 Write unit tests in `api/tests/system-prompt.test.ts`
    - Contains the menu and every bus route and pharmacy name, does not contain the account balance
    - _Requirements: 8.3, 8.4, 8.8_
  - [ ] 8.4 Write tests in `api/tests/gemini-client.test.ts` with stubbed `fetch`
    - 2xx case (key in `x-goog-api-key`, not in the URL), non-2xx case rejects, aborted request rejects (fake timers), missing key returns `undefined` without calling `fetch`
    - Spy on `console.log`, `console.error` and `console.warn` and assert the fake key never appears in any logged output
    - _Requirements: 7.4, 7.5, 7.7, 7.8, 7.9, 11.7_
  - [ ] 8.5 Update `api/_src/ussd.ts` to use the async handler
    - `handleGatewayRequest(input, deps?)` becomes async, calls `handleUssdAsync({ text }, deps ?? { ai: makeGeminiAiFromEnv() })`, then the existing `respond-format` step
    - Keep status codes, `Allow: POST`, and the 200 `text/plain; charset=utf-8` `` `${type} ${body}` `` contract; read no other environment variable
    - Update the default Vercel handler to await the result
    - _Requirements: 7.9, 7.10, 7.11, 7.12, 1.1_
  - [ ]* 8.6 Write tests in `api/tests/ussd-gateway.test.ts`
    - With an injected stub `ai`, `0*question` returns `END` with the sanitized answer; with no `ai`, `0*envoyer` returns the transfer fallback; non-AI inputs unchanged
    - _Requirements: 7.10, 7.11_

- [ ] 9. Dev middleware and secrets hygiene
  - [ ] 9.1 Update `web/vite-plugin-ussd-dev.ts`
    - Await the now-async `handleGatewayRequest`, load `.env` from the repository root with `process.loadEnvFile` inside try/catch (no `dotenv`, no `VITE_` prefix), keep the key out of responses and logs
    - Absent `.env` or missing key means no `ai` is injected
    - _Requirements: 9.1, 9.2, 9.3, 9.6, 7.8_
  - [ ] 9.2 Verify `.gitignore` excludes `.env*` and that no tracked file contains a real key
    - Fix `.gitignore` if the Env_File is not excluded; confirm test fixtures use fake keys only
    - _Requirements: 9.4, 9.5_

- [ ] 10. Bundle and smoke test
  - [ ] 10.1 Confirm `web/vite.api.config.ts` bundles `async-handler`, the Gemini client and the system prompt into `api/_build/ussd.mjs` with only Node built-ins external
    - Change the config only if the build fails or leaves a non-built-in import external
    - _Requirements: 10.2_
  - [ ] 10.2 Extend `scripts/smoke-api.mjs` with a `0*envoyer` POST (no `GEMINI_API_KEY`)
    - Assert the response matches `/^END /` and contains `*369# puis 2`
    - _Requirements: 10.3_

- [ ] 11. Simulator demo script and existing test updates
  - [ ] 11.1 Update `web/src/lib/demo-scripts.ts`
    - Add `{ kind: 'text'; char: string }` to `DemoStep`; the `ai` demo dials `*369*0#`, presses Call, types `Quelle pharmacie est de garde à Kara ?` as `text` steps, then presses Call
    - Leave the other demos unchanged
    - _Requirements: 10.6_
  - [ ] 11.2 Update the `runDemo` loop in `web/src/components/UssdSession.tsx`
    - Three-way switch: `key` and `text` both call `pressKey`, `call` calls `call()`; no other Simulator change
    - _Requirements: 10.6, 10.7_
  - [ ]* 11.3 Write a test in `web/tests/demo-scripts.test.ts`
    - The `ai` script produces the dial segment, then the 38 characters of the question as `text` steps, then `call`; other scripts are unchanged
    - _Requirements: 10.6, 10.8_
  - [ ] 11.4 Update `web/tests/support/in-process-gateway.ts` to `await` the async `handleGatewayRequest` before building the fake `Response`
    - _Requirements: 10.1_
  - [ ] 11.5 Update the second assertion of `web/tests/ai-stub-flow.integration.test.ts`
    - Compare against `await handleUssdAsync({ text: \`0*${reply}\` }, {})` (deterministic fallback) instead of the old stub text; keep the bare `0` assertion unchanged
    - _Requirements: 10.1, 10.7_

- [ ] 12. Final checkpoint - all gates
  - Run `pnpm test`, `pnpm lint` (tsc in every package), `pnpm build`, `pnpm smoke:api` and `pnpm check:manifests`; all must pass and the original 133 tests must still pass
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 11.8_

## Notes

- Tasks marked with `*` are optional. Everything required by Requirement 11 (tasks 2.2, 2.3, 3.2, 3.3, 3.4, 6.1 to 6.4, 8.4) is mandatory.
- Task 11.5 changes a test expectation on purpose: the AI stub reply is replaced by the feature, as the design states.
- Each task references specific requirements for traceability.
- Checkpoints ensure incremental validation.
- Property tests validate universal correctness properties; unit tests validate examples and edge cases.
- The Core must stay free of `fetch`, `process.env` and browser globals.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "3.1", "4.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "3.2", "3.3", "3.4", "4.2"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["6.2"] },
    { "id": 8, "tasks": ["6.3"] },
    { "id": 9, "tasks": ["6.4"] },
    { "id": 10, "tasks": ["7"] },
    { "id": 11, "tasks": ["8.1"] },
    { "id": 12, "tasks": ["8.2", "8.3"] },
    { "id": 13, "tasks": ["8.4", "8.5"] },
    { "id": 14, "tasks": ["8.6", "9.1", "9.2", "10.1", "10.2", "11.1", "11.4"] },
    { "id": 15, "tasks": ["11.2", "11.5"] },
    { "id": 16, "tasks": ["11.3"] },
    { "id": 17, "tasks": ["12"] }
  ]
}
```
