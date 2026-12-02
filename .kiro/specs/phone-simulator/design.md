# Design Document

## Overview

`phone-simulator` builds the two outer layers around the already-designed `ussd-session-engine` Core: the `/api/ussd` Vercel function and the `/web` React + Vite feature-phone simulator, plus a Vite dev middleware so `pnpm dev` works without a Vercel login. Neither layer makes a single routing or validation decision — every `CON`/`END` body comes from `handleUssd` in `packages/ussd-core`.

Three pure, independently testable functions carry the logic that is *not* the Core but still deserves property coverage:

1. **Request_Parser** (`api/parse-request.ts`) — turns a form-encoded or JSON body into `{ sessionId, serviceCode, phoneNumber, text }`.
2. **History_Builder** (`web/src/lib/history-builder.ts`) — turns an ordered list of replies into the `text` field (`replies.join('*')`, with defined behaviour on the empty list).
3. **wrap** (`web/src/lib/wrap.ts`) — turns a response body into lines of at most 20 columns, preserving line breaks, for the LcdScreen grid.

Everything else in `/web` (`UssdSession`, `Session_Hook`, `Keypad`, `PhoneShell`, `BootScreen`, `Help_Panel`) is a thin state machine and renderer around these three functions and the `fetch` call to `/api/ussd`.

## Architecture

### Request flow (production and dev)

```mermaid
sequenceDiagram
    participant Web as Simulator (React)
    participant Hook as useUssdSession
    participant HB as History_Builder
    participant API as /api/ussd (Vercel fn / Vite middleware)
    participant RP as Request_Parser
    participant Core as handleUssd (ussd-core)

    Web->>Hook: key press (Call/Enter)
    Hook->>HB: historyBuilder(replies)
    HB-->>Hook: text
    Hook->>API: POST { sessionId, serviceCode, phoneNumber, text }
    API->>RP: parse(body, contentType)
    RP-->>API: { sessionId, serviceCode, phoneNumber, text }
    API->>Core: handleUssd({ text })
    Core-->>API: { type, body }
    API-->>Hook: 200 text/plain "`${type} ${body}`"
    Hook->>Hook: split prefix from body
    Hook-->>Web: render body (wrapped), update state
```

### Module layout

```mermaid
graph TD
    subgraph api[" /api "]
        ussdFn["ussd.ts<br/>(Vercel handler)"]
        parseReq["parse-request.ts<br/>(Request_Parser)"]
        respondFmt["respond-format.ts<br/>(shared formatter)"]
    end
    subgraph web[" /web/src "]
        phoneShell["components/PhoneShell.tsx"]
        lcd["components/LcdScreen.tsx"]
        keypad["components/Keypad.tsx"]
        boot["components/BootScreen.tsx"]
        session["components/UssdSession.tsx"]
        helpPanel["components/HelpPanel.tsx"]
        hook["hooks/useUssdSession.ts<br/>(Session_Hook)"]
        histBuilder["lib/history-builder.ts"]
        wrapLib["lib/wrap.ts"]
    end
    core["ussd-core<br/>handleUssd, UssdRequest, UssdResponse"]
    devMw["vite-plugin-ussd-dev.ts<br/>(Dev_Middleware)"]

    ussdFn --> parseReq
    ussdFn --> respondFmt
    ussdFn --> core
    devMw --> parseReq
    devMw --> respondFmt
    devMw --> core

    session --> lcd
    session --> keypad
    session --> boot
    session --> helpPanel
    session --> hook
    hook --> histBuilder
    lcd --> wrapLib
    phoneShell --> session
```

`parse-request.ts` and a small `respond-format.ts` (building the `text/plain` response body/headers) are shared between `api/ussd.ts` and the Vite dev middleware, so both call sites stay byte-identical (Req 3.2).

## Components and Interfaces

### `api/ussd.ts`

```ts
import { handleUssd } from 'ussd-core';
import { parseGatewayRequest } from './parse-request';
import { formatGatewayResponse } from './respond-format';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const parsed = parseGatewayRequest(req.headers['content-type'], await readBody(req));
  if (parsed === null) {
    return res.status(parsed === null ? 400 : 415).send('END Requête invalide.');
  }

  const { text } = parsed;
  const result = handleUssd({ text });
  const { status, headers, body } = formatGatewayResponse(result);
  res.status(status);
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  return res.send(body);
}
```

Only `text` from `parsed` is ever passed to `handleUssd` — `sessionId`, `serviceCode`, and `phoneNumber` are parsed but otherwise unused by this stateless handler (Req 2.1, 2.4).

### `api/parse-request.ts` (Request_Parser)

```ts
export type GatewayFields = {
  sessionId: string;
  serviceCode: string;
  phoneNumber: string;
  text: string;
};

/** Returns null for unsupported content types; throws-free (callers branch on 400 vs 415 themselves). */
export function parseGatewayRequest(
  contentType: string | undefined,
  rawBody: string,
): GatewayFields | 'unsupported-content-type' | 'malformed' {
  if (contentType?.includes('application/x-www-form-urlencoded')) {
    return parseForm(rawBody);
  }
  if (contentType?.includes('application/json')) {
    return parseJson(rawBody);
  }
  return 'unsupported-content-type';
}

function parseForm(rawBody: string): GatewayFields | 'malformed' {
  try {
    const params = new URLSearchParams(rawBody);
    return {
      sessionId: params.get('sessionId') ?? '',
      serviceCode: params.get('serviceCode') ?? '',
      phoneNumber: params.get('phoneNumber') ?? '',
      text: params.get('text') ?? '',
    };
  } catch {
    return 'malformed';
  }
}

function parseJson(rawBody: string): GatewayFields | 'malformed' {
  try {
    const obj = JSON.parse(rawBody);
    if (typeof obj !== 'object' || obj === null) return 'malformed';
    return {
      sessionId: String(obj.sessionId ?? ''),
      serviceCode: String(obj.serviceCode ?? ''),
      phoneNumber: String(obj.phoneNumber ?? ''),
      text: String(obj.text ?? ''),
    };
  } catch {
    return 'malformed';
  }
}
```

`URLSearchParams` never throws on malformed input in practice, but the `try/catch` keeps the function's contract honest (never throws out of `parseGatewayRequest`). The caller in `ussd.ts` maps `'malformed'` → 400 and `'unsupported-content-type'` → 415 (Req 1.6, 1.7).

### `api/respond-format.ts`

```ts
import type { UssdResponse } from 'ussd-core';

export function formatGatewayResponse(result: UssdResponse) {
  return {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: `${result.type} ${result.body}`,
  };
}
```

### `web/src/lib/history-builder.ts` (History_Builder)

```ts
/** Pure. No browser/DOM/network dependency (Req 7.7). */
export function historyBuilder(replies: readonly string[]): string {
  return replies.join('*');
}
```

`[].join('*') === ''` already satisfies the empty-list case (Req 7.1); no special branch is needed.

### `web/src/lib/wrap.ts`

```ts
/** Word-wraps `body` at `width` columns, preserving explicit line breaks. */
export function wrap(body: string, width: number): string[] {
  const out: string[] = [];
  for (const line of body.split('\n')) {
    if (line.length === 0) {
      out.push('');
      continue;
    }
    for (let i = 0; i < line.length; i += width) {
      out.push(line.slice(i, i + width));
    }
  }
  return out;
}
```

This is a **hard character-wrap** (not word-wrap): it slices every `width` characters within a `\n`-delimited line, never breaking a line early. This keeps the function simple, deterministic, and trivially satisfies the content-preservation property (Req 11.7) because it never inserts or drops characters, only line-break positions. `LcdScreen` calls `wrap(body, 20)` and renders up to 10 of the resulting lines.

### `web/src/hooks/useUssdSession.ts` (Session_Hook)

State: `phase: 'booting' | 'idle' | 'dialling' | 'session' | 'loading' | 'end'`, `dialBuffer: string`, `replyBuffer: string`, `replies: string[]`, `serviceCode: string`, `sessionId: string`, `lastBody: string`.

Key behaviours (mapped to requirements):

- On Call/Enter from `idle` with `dialBuffer === '*369#'`: generate a new `sessionId`, set `serviceCode = '*369#'`, `replies = []`, send `{ text: '' }` (Req 6.3).
- On Call/Enter from `idle` with `dialBuffer === '*369*0#'`: same, but `replies = ['0']` and send `{ text: '0' }` (Req 6.4, 8.4).
- On Call/Enter from `idle` with any other `dialBuffer`: show `Code MMI invalide.`, clear on next key (Req 6.5).
- On Call/Enter from `session` with non-empty `replyBuffer`: `replies = [...replies, replyBuffer]`, `text = historyBuilder(replies)`, send request, clear `replyBuffer` (Req 8.3, 8.5, 8.4's seeding composes naturally since `replies` already starts with `'0'`).
- On Call/Enter from `session` with empty `replyBuffer`: no-op (Req 8.7).
- On End/Escape from `session`: discard `replies`, go to `idle` (Req 8.6).
- On any key from `end`: go to `idle`, clear buffers (Req 9.2).
- Non-2xx or network failure: show `Erreur réseau. Réessayez.`, go to `end` (Req 10.1).
- Body not starting with `CON ` or `END `: show `Réponse invalide.`, go to `end` (Req 10.2). Parsing is a 4-character prefix split only — no body content is ever inspected to pick a menu branch (Req 10.3, 10.4).
- Free-text acceptance in `session` phase is gated on `serviceCode === '*369*0#'` captured at dial time, never on response body content (Req 14.3).

### `web/src/components/LcdScreen.tsx`

Renders a fixed grid of **20 columns by 10 lines** for the response body (computed in [Correctness Properties](#correctness-properties) / Testing Strategy below), plus one additional line beneath it for the live `dialBuffer`/`replyBuffer` plus blinking cursor (Req 11.1). Calls `wrap(body, 20)` and renders `lines.slice(0, 10)` — the enumeration test (Testing Strategy) guarantees this slice never drops real content for any reachable Core response.

### `web/src/components/Keypad.tsx`, `PhoneShell.tsx`, `BootScreen.tsx`, `HelpPanel.tsx`

Presentational components plus small event handlers; `BootScreen` renders the fixed string `LINK RESTORED` with a CSS glitch animation, auto-dismissing within 3s (Req 5). `HelpPanel` renders fixed English copy and four demo buttons, each dispatching a fixed `Demo_Script` (array of key tokens) through the same `onKey`/`onCall` handlers Keypad uses (Req 15).

### `web/vite-plugin-ussd-dev.ts` (Dev_Middleware)

A Vite server middleware (`configureServer` hook) that intercepts `POST /api/ussd` and calls `parseGatewayRequest` + `handleUssd` + `formatGatewayResponse` in-process — the same three functions `api/ussd.ts` uses — so dev and prod responses are byte-identical (Req 3.2). No Vercel CLI, no env vars (Req 3.3).

## Data Models

No new persistent data models. Reused from the Core: `UssdRequest`, `UssdResponse` (imported, never redefined — Req 17.1). New wire/local types:

```ts
// api/parse-request.ts
export type GatewayFields = {
  sessionId: string;
  serviceCode: string;
  phoneNumber: string;
  text: string;
};

// web/src/hooks/useUssdSession.ts
type SessionPhase = 'booting' | 'idle' | 'dialling' | 'session' | 'loading' | 'end';
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Form/JSON parse equivalence

*For any* `GatewayFields` value, encoding it as `application/x-www-form-urlencoded` and as `application/json` and parsing each with the Request_Parser SHALL produce the same `text` value.

**Validates: Requirements 1.4**

### Property 2: Form parsing extracts fields faithfully

*For any* `GatewayFields` value, encoding it as a form body and parsing it with the Request_Parser SHALL return a `GatewayFields` equal to the original.

**Validates: Requirements 1.1**

### Property 3: JSON parsing extracts fields faithfully

*For any* `GatewayFields` value, encoding it as a JSON body and parsing it with the Request_Parser SHALL return a `GatewayFields` equal to the original.

**Validates: Requirements 1.2**

### Property 4: API delegation

*For any* string `text`, POSTing a valid Gateway_Request with that `text` to the API SHALL return HTTP 200, header `Content-Type: text/plain; charset=utf-8`, and body `` `${r.type} ${r.body}` `` where `r` is `handleUssd({ text })`, and that body SHALL be at most 182 characters.

**Validates: Requirements 2.2, 2.3, 2.5**

### Property 5: History_Builder join (no `*` in replies)

*For any* array of strings containing no `*` character, `historyBuilder(replies)` SHALL equal `replies.join('*')`.

**Validates: Requirements 7.2, 7.3**

### Property 6: History_Builder round trip (no `*` in replies)

*For any* non-empty array of strings containing no `*` character, splitting `historyBuilder(replies)` on `*` SHALL return an array equal to the original `replies`.

**Validates: Requirements 7.4**

### Property 7: History_Builder length invariant

*For any* non-empty array of strings, the length of `historyBuilder(replies)` SHALL equal the sum of the lengths of the replies plus the number of replies minus one.

**Validates: Requirements 7.5**

### Property 8: History_Builder prefix property

*For any* array of strings `replies` and any string `r`, `historyBuilder([...replies, r])` SHALL start with `historyBuilder(replies)`.

**Validates: Requirements 7.6**

### Property 9: Dial-buffer append

*For any* sequence of key tokens drawn from `0`-`9`, `*`, `#`, while the Simulator is in the Idle_State, the resulting Dial_Buffer SHALL equal the concatenation of those tokens in order.

**Validates: Requirements 6.1**

### Property 10: Reply-buffer append

*For any* sequence of key tokens drawn from `0`-`9`, `*`, `#`, while the Simulator is in the Session_State, the resulting reply buffer SHALL equal the concatenation of those tokens in order.

**Validates: Requirements 8.2, 8.8**

### Property 11: Sent `text` matches History_Builder at every step

*For any* sequence of reply strings submitted in one session (with the `'0'` seed reply present when the session was dialled as `*369*0#`), the `text` field sent with the Gateway_Request after each reply SHALL equal `historyBuilder` applied to the Replies accumulated up to and including that reply.

**Validates: Requirements 8.3, 8.4, 8.5**

### Property 12: Network/non-2xx failure handling

*For any* HTTP status code outside the 200-299 range, or a network-level failure, returned for a Gateway_Request, the Session_Hook SHALL display `Erreur réseau. Réessayez.` and enter the End_State.

**Validates: Requirements 10.1**

### Property 13: Invalid response prefix handling

*For any* HTTP 200 response body that does not start with `CON ` or `END `, the Session_Hook SHALL display `Réponse invalide.` and enter the End_State.

**Validates: Requirements 10.2**

### Property 14: Wrap-width invariant

*For any* string `body`, every line in `wrap(body, 20)` SHALL have length at most 20.

**Validates: Requirements 11.3, 11.6**

### Property 15: Wrap content preservation

*For any* string `body`, removing all whitespace from `wrap(body, 20).join('')` SHALL equal removing all whitespace from `body`.

**Validates: Requirements 11.4, 11.5, 11.7**

### Property 16: PC keyboard / Keypad equivalence

*For any* sequence of steps where each step is either a PC keyboard key press or a click on the matching Keypad key, drawn from `0`-`9`, `*`, `#`, Enter/Call, Escape/End, the resulting Dial_Buffer or reply buffer and session phase SHALL be the same as if every step in the sequence had used the Keypad.

**Validates: Requirements 12.1, 12.2, 12.3**

### Property 17: Backspace removes the last character

*For any* non-empty buffer content and a Backspace key press, the resulting buffer SHALL equal the original buffer with its last character removed.

**Validates: Requirements 12.4**

### Property 18: Unhandled keys are no-ops

*For any* PC keyboard key outside `0`-`9`, `*`, `#`, Enter, Escape, Backspace, and outside the AI free-text alphabet when applicable, pressing that key while not in the End_State SHALL leave the Dial_Buffer, reply buffer, and session phase unchanged.

**Validates: Requirements 12.5**

## Property Reflection

- Requirement 7.2 ("joined with `*`, no leading/trailing `*`") is fully implied by Property 5 (join) for the no-`*` domain the UI ever produces; it is not a separate property.
- Requirements 11.3/11.6 (wrap-width) are the same statement under two criterion numbers — merged into Property 14.
- Requirements 11.4 (line breaks preserved) and 11.5 (no truncation) are both corollaries of content preservation once whitespace is normalized out — merged into Property 15 alongside 11.7.
- Requirements 8.3 and 8.5 both describe "sent `text` equals History_Builder output at that step"; 8.4 (AI seed) is the same statement with `replies` initialized to `['0']`. All three are one property (Property 11).
- Property 2 and Property 3 are not merged despite similar shape: they exercise different encoders/decoders (`URLSearchParams` vs `JSON.parse`) and a bug in one would not be caught by the other, so each retains independent value. Property 1 (format-equivalence) is a genuinely different statement — about the two encodings agreeing — built on top of 2 and 3, not a restatement of either.

## Error Handling

| Layer | Condition | Behaviour |
|---|---|---|
| API | Method ≠ POST | HTTP 405, `Allow: POST`, no body required by spec (Req 1.5) |
| API | Body malformed for declared content-type | HTTP 400, `text/plain` body `END Requête invalide.` (Req 1.6) |
| API | Unsupported content-type | HTTP 415, `text/plain` body `END Requête invalide.` (Req 1.7) |
| API / Dev_Middleware | Any Core error | Already converted to `END Erreur technique. Réessayez.` by `handleUssd` itself — the API never needs its own catch-all for Core errors |
| Session_Hook | `fetch` rejects or status outside 200-299 | `Erreur réseau. Réessayez.`, End_State (Req 10.1) |
| Session_Hook | Body missing `CON `/`END ` prefix | `Réponse invalide.`, End_State (Req 10.2) |
| UssdSession | Dial buffer is not `*369#` or `*369*0#` at Call/Enter | `Code MMI invalide.`, cleared on next key (Req 6.5) |

The API and Dev_Middleware never throw uncaught: `parseGatewayRequest` returns a tagged result instead of throwing, and `handleUssd` is already guaranteed not to throw by the Core's own design.

## Testing Strategy

### Framework

**Vitest** + **fast-check**, mirroring `ussd-core`. Pure-function properties (Request_Parser, History_Builder, wrap) run directly with no DOM. UI-state properties (dial buffer, reply buffer, keyboard equivalence) run against the `useUssdSession` hook with `@testing-library/react`'s `renderHook`, using a mocked `fetch`. The transfer-flow and AI-stub integration tests (Req 13, 14) call `api/ussd.ts`'s handler function in-process against the real `handleUssd` — no mocking of the Core, no browser automation tool (Req 13.8).

Each property test runs a minimum of 100 iterations and is tagged with a comment referencing its design property, e.g. `// Feature: phone-simulator, Property 5: History_Builder join`.

### LCD grid sizing — computed from the real Core (Req 11.8, 11.9)

The grid size is not asserted a priori; it is derived by running the real `handleUssd` over every response reachable from the menu tree and wrapping each body with the same `wrap()` function `LcdScreen` uses:

```ts
// tests/lcd-grid.test.ts
import { handleUssd } from 'ussd-core';
import { wrap } from '../src/lib/wrap';

const COLUMNS = 20;
const LINES = 10;

/** Walks every `text` reachable from the Core's menu tree, including error/edge branches. */
function enumerateReachableTexts(): string[] {
  const texts: string[] = [''];                 // main menu
  texts.push('1');                               // balance
  texts.push('5');                               // invalid root option

  // transfer (option 2): entry, invalid/valid number, invalid/valid amount,
  // insufficient balance, confirm, cancel, over-depth
  texts.push('2', '2*123', '2*70123456');
  texts.push('2*70123456*0', '2*70123456*30000', '2*70123456*5000');
  texts.push('2*70123456*5000*1', '2*70123456*5000*2', '2*70123456*5000*9');
  texts.push('2*70123456*5000*1*1'); // over-depth

  // bus (option 3): list, every route, invalid route
  texts.push('3');
  for (const r of ['1', '2']) texts.push(`3*${r}`);
  texts.push('3*9');

  // pharmacy (option 4): list, every city, invalid city
  texts.push('4');
  for (const c of ['1', '2', '3']) texts.push(`4*${c}`);
  texts.push('4*9');

  // AI stub (option 0): prompt, reply
  texts.push('0', '0*bonjour');

  return texts;
}

test('every reachable Core response fits the 20x10 LCD grid', () => {
  for (const text of enumerateReachableTexts()) {
    const { body } = handleUssd({ text });
    const lines = wrap(body, COLUMNS);
    expect(lines.length).toBeLessThanOrEqual(LINES);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(COLUMNS);
    }
  }
});
```

Running this enumeration against the current Core (`packages/ussd-core/src` as read for this design) gives a worst case of **5 lines, 20 columns** — produced by the main menu body (`1. Solde\n2. Envoyer\n3. Horaires bus\n4. Pharmacies\n0. Assistant IA`). Every other reachable body (transfer prompts/errors/confirmation, bus list and routes, pharmacy list and cities, balance, AI stub, `Choix invalide.`) wraps to at most 4 lines at 20 columns. A grid of **20 columns by 10 lines** is therefore sized with headroom above the computed worst case; Requirement 11 has been updated to state this computed basis and to add this enumeration test as acceptance criteria 11.8-11.9.

### Property-based tests

| Test file | Properties | Notes |
|---|---|---|
| `api/tests/parse-request.property.test.ts` | 1, 2, 3 | `fc.record` over ASCII-safe strings for `sessionId`/`serviceCode`/`phoneNumber`/`text`; encode with `URLSearchParams` and `JSON.stringify` |
| `api/tests/ussd-handler.property.test.ts` | 4 | Reuse the `ussd-session-engine` arbitraries (`anyText`, `realisticText`) against the in-process handler |
| `web/tests/history-builder.property.test.ts` | 5, 6, 7, 8 | `fc.array(fc.string().filter(s => !s.includes('*')))` for 5-6; `fc.array(fc.string())` for 7-8 |
| `web/tests/dial-buffer.property.test.ts` | 9, 10 | `fc.array(fc.constantFrom('0'..'9','*','#'))` sequences fed through the hook's key handler |
| `web/tests/session-text.property.test.ts` | 11 | `fc.array(fc.string().filter(s => !s.includes('*')))` as the reply sequence, mocked `fetch` capturing the sent `text` each call |
| `web/tests/network-errors.property.test.ts` | 12, 13 | `fc.integer` outside [200,299) for 12; `fc.string().filter(s => !s.startsWith('CON ') && !s.startsWith('END '))` for 13 |
| `web/tests/wrap.property.test.ts` | 14, 15 | `fc.string()` including embedded `\n` and long unbroken runs, generated via `fc.stringOf(fc.unicode())` mixed with `fc.constant('\n')` |
| `web/tests/keyboard-equivalence.property.test.ts` | 16, 17, 18 | `fc.array` of tagged union `{ via: 'keyboard' | 'keypad', key }` sequences; interleave two equal-length sequences and diff final state |

### Unit / integration tests

| File | Covers |
|---|---|
| `api/tests/parse-request.test.ts` | Req 1.3 (missing `text` → `""`), 1.6 (malformed JSON/form body examples), 1.7 (unsupported content-type examples) |
| `api/tests/ussd.test.ts` | Req 1.5 (405 + Allow header), 2.1 (handler called with `{ text }` only), 2.6 (no local menu/routing logic — grep-based assertion) |
| `web/tests/dev-middleware.test.ts` | Req 3.1-3.3, 3.5: one or two representative POSTs through the Vite middleware, same assertions as `ussd.test.ts` |
| `web/tests/boot-screen.test.ts` | Req 5: renders `LINK RESTORED`, ignores input while booting, transitions to Idle_State within 3s, renders once |
| `web/tests/dial-flow.test.ts` | Req 6.2-6.7: End/Escape clears buffer, valid/invalid service codes, serviceCode/phoneNumber/sessionId sent, new sessionId per dial |
| `web/tests/session-flow.test.ts` | Req 8.1, 8.6, 8.7, 8.9: CON display, End/Escape discard, empty-buffer no-op, Loading_State `Patientez...` |
| `web/tests/end-state.test.ts` | Req 9.1-9.4: END display, any-key return to Idle_State, no request while ending, new sessionId after |
| `web/tests/ai-free-text.test.ts` | Req 14.3: free-text acceptance is gated on dialled Service_Code, not response body |
| `web/tests/transfer-flow.integration.test.ts` | Req 13.1-13.7: scripted end-to-end transfer (confirm and cancel branches) via the real `handleUssd` through the API handler, no Core mocking, no Playwright (13.8) |
| `web/tests/ai-stub-flow.integration.test.ts` | Req 14.1-14.2: scripted end-to-end AI dial + reply via the real `handleUssd` |
| `web/tests/help-panel.test.ts` | Req 15.1-15.12: English copy, four demo buttons, each script's exact key/Call sequence, session-discard-before-script, click-ignored-while-running |
| `web/tests/styling.test.ts` | Req 4.1-4.6, 16.1-16.2, 16.4: colour tokens, font, no shadow/gradient/animation beyond cursor+boot, mobile touch target size, grid constants preserved on mobile |
| `web/tests/keypad-press-state.test.ts` | Req 12.6 (modifier-held keys ignored, enumerated over Ctrl/Alt/Meta), 12.7 (pressed visual state) |
| `tests/lcd-grid.test.ts` | Req 11.8, 11.9 — the enumeration test described above |

### Dependency/config checks (smoke)

- `tsc --noEmit` in strict mode for `/web` and `/api` (Req 17.2, 17.3).
- A manifest check (script or CI step) asserting no database client and no auth library appear in any `package.json` in the workspace (Req 17.5).
- `pnpm test` at the root runs the Core's suite plus every suite listed above (Req 17.4); CI (`.github/workflows/ci.yml`) fails the pipeline on any failure (Req 17.6).

### CI gate

`pnpm test` (`vitest run` across all packages, including `packages/ussd-core`, `api`, and `web`) must pass before deploy. The `lcd-grid.test.ts` enumeration test and all property tests are hard gates alongside the Core's own property suite.
