# Design Document

## Overview

`ussd-session-engine` is the pure TypeScript core of the `*369#` service. It lives in `packages/ussd-core` and exposes one public function: `handleUssd({ text }) → UssdResponse`. The function is completely stateless — the entire session state is encoded in the `text` string passed by the Africa's Talking gateway on each request. No database, no HTTP calls, no browser globals.

The design follows a classic dispatcher pattern:

1. `handleUssd` wraps the call in a try/catch to guarantee it never throws.
2. `router` parses `text` into segments, enforces a depth guard, then delegates to a menu handler.
3. Each menu handler uses `respond()` to construct a validated response.
4. `respond()` is the single enforcement point for the 182-character length invariant; it throws if violated, and that throw is caught by `handleUssd`.

**GSM 7-bit character rule**: All user-visible body strings MUST use only characters from the GSM 03.38 Basic Character Set or its extension table. Permitted accented/special characters from the GSM 03.38 Basic Character Set include: `é è à ù ì ò É Ç`. Forbidden characters — not in the GSM 03.38 set — include: `ê ô â î û ë ï ç` (lowercase c-cedilla), Unicode arrows (`→`, `←`, `⇒`), narrow no-break space (U+202F), typographic quotes (`"`, `"`, `'`, `'`), and emoji. Using a forbidden character can cause the gateway to fragment the message or display garbage on the handset.

All mock data is static in-memory objects in `src/data/`; the handlers import from there directly.

## Architecture

### Call flow

```mermaid
sequenceDiagram
    participant API as /api/ussd (Vercel fn)
    participant H  as handleUssd()
    participant R  as router()
    participant MH as menu handler
    participant RP as respond()

    API->>H: { text }
    H->>R: text
    R->>R: split on '*' → segments[]
    R->>R: apply segment count guard
    R->>MH: segments
    MH->>RP: (type, body)
    RP-->>MH: UssdResponse (or throws if >182 chars)
    MH-->>R: UssdResponse
    R-->>H: UssdResponse
    H-->>API: UssdResponse
    note over H: any throw → { type:'END', body:'Erreur technique. Réessayez.' }
```

### Module dependency graph

```mermaid
graph TD
    index["index.ts<br/>(public export surface)"]
    router["router.ts"]
    respond["respond.ts"]
    balance["menus/balance.ts"]
    transfer["menus/transfer.ts"]
    bus["menus/bus.ts"]
    pharmacy["menus/pharmacy.ts"]
    aistub["menus/ai-stub.ts"]
    types["types.ts"]
    accounts["data/accounts.ts"]
    busdata["data/bus-schedules.ts"]
    pharmdata["data/pharmacies.ts"]
    format["format.ts"]

    index --> router
    index --> types
    router --> respond
    router --> balance
    router --> transfer
    router --> bus
    router --> pharmacy
    router --> aistub
    balance --> respond
    balance --> accounts
    transfer --> respond
    transfer --> accounts
    transfer --> format
    bus --> respond
    bus --> busdata
    pharmacy --> respond
    pharmacy --> pharmdata
    aistub --> respond
    balance --> format
```

## Components and Interfaces

### `types.ts`

Canonical type definitions imported by all other modules, the API layer, and the frontend.

```ts
export type UssdRequest = {
  text: string; // "" on first dial; "*"-joined user inputs thereafter
};

export type UssdResponse = {
  type: 'CON' | 'END';
  body: string; // `${type} ${body}`.length ≤ 182
};
```

### `index.ts`

Public export surface. Contains `handleUssd` and re-exports the types.

```ts
import { router } from './router';
import type { UssdRequest, UssdResponse } from './types';

export type { UssdRequest, UssdResponse };

export function handleUssd(req: UssdRequest): UssdResponse {
  try {
    return router(req.text);
  } catch {
    return { type: 'END', body: 'Erreur technique. Réessayez.' };
  }
}
```

**Responsibility**: the only guarantee surface for the no-throw contract (Req 1.4, 1.5, 2.4).

### `respond.ts`

Houses the `respond()` helper and the `RespondFn` type. Extracted here to avoid circular imports: `router.ts` and all menu handlers import from `respond.ts`; nothing in `respond.ts` imports from `router.ts` or any handler.

```ts
import type { UssdResponse } from './types';

export type RespondFn = (type: 'CON' | 'END', body: string) => UssdResponse;

export function respond(type: 'CON' | 'END', body: string): UssdResponse {
  const full = `${type} ${body}`;
  if (full.length > 182) throw new Error(`USSD response exceeds 182 chars: ${full.length}`);
  return { type, body };
}
```

### `format.ts`

Pure formatting utilities. No imports from other modules in `ussd-core`. Must not use `Intl.NumberFormat` or any locale-sensitive API.

```ts
/**
 * Formats an integer amount as a French-style FCFA string.
 * Uses ASCII space (U+0020) as thousands separator — GSM 7-bit safe.
 * Does NOT use Intl.NumberFormat (no browser/Node locale dependency).
 *
 * formatFcfa(25000)  → "25 000 FCFA"
 * formatFcfa(1000)   → "1 000 FCFA"
 * formatFcfa(500)    → "500 FCFA"
 * formatFcfa(0)      → "0 FCFA"
 */
export function formatFcfa(amount: number): string {
  const intStr = Math.trunc(amount).toString();
  // Insert ASCII space every 3 digits from the right
  const withSeparators = intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${withSeparators} FCFA`;
}
```

### `router.ts`

```ts
// Internal helper — used by every menu handler
function respond(type: 'CON' | 'END', body: string): UssdResponse {
  const full = `${type} ${body}`;
  if (full.length > 182) throw new Error(`USSD response exceeds 182 chars: ${full.length}`);
  return { type, body };
}

// Max number of segments allowed per root option
const MAX_DEPTH: Record<string, number> = {
  '':  1, // text="" → [""] — exactly 1 segment, the empty string
  '0': 2,
  '1': 1,
  '2': 4,
  '3': 2,
  '4': 2,
};

export function router(text: string): UssdResponse {
  const segments = text.split('*');
  const root = segments[0]; // "" | "0" | "1" | "2" | "3" | "4" | other

  // Segment count guard (Req 4)
  const maxDepth = MAX_DEPTH[root];
  if (maxDepth !== undefined && segments.length > maxDepth) {
    return respond('END', 'Choix invalide.');
  }

  // Dispatch
  if (root === '')  return mainMenu(respond);
  if (root === '1') return balance(segments, respond);
  if (root === '2') return transfer(segments, respond);
  if (root === '3') return bus(segments, respond);
  if (root === '4') return pharmacy(segments, respond);
  if (root === '0') return aiStub(segments, respond);

  return respond('END', 'Choix invalide.');
}
```

The `respond` helper is imported from `./respond` and passed into each handler so handlers never build response strings manually. This keeps the 182-char enforcement centralised.

### `menus/balance.ts` (option 1)

Accepts `segments` (always length 1 after the guard) and returns the mock balance.

```ts
export function balance(
  _segments: string[],
  respond: RespondFn,
): UssdResponse {
  return respond('END', `Votre solde: ${formatFcfa(MOCK_ACCOUNT.balance)}.`);
}
```

### `menus/transfer.ts` (option 2)

Multi-step, entirely stateless — step is determined by `segments.length`.

| `segments.length` | Step | Action |
|---|---|---|
| 1 | Entry | CON: prompt for recipient number |
| 2 | Recipient entered | Validate `/^\d{8}$/`; valid → CON prompt amount; invalid → END error |
| 3 | Amount entered | Validate number again; validate amount `/^[1-9]\d*$/`; check balance; valid → CON confirmation prompt |
| 4 | Confirmation entered | Re-validate number + amount + balance; `segments[3]==='1'` → END success; else → END cancel |

Re-validation at step 4 is deliberate: the function is stateless, so it re-derives correctness from scratch on every call.

Canonical French messages:
- Recipient prompt: `Entrez le numéro du destinataire (8 chiffres):`
- Amount prompt: `Entrez le montant en FCFA:`
- Confirmation prompt: `Envoyer ${formatFcfa(amt)} a {num}?\n1. Confirmer\n2. Annuler`
- Invalid number: `Numéro invalide. Transfert annulé.`
- Invalid amount: `Montant invalide. Transfert annulé.`
- Insufficient balance: `Solde insuffisant. Transfert annulé.`
- Success: `Transfert confirmé. ${formatFcfa(amt)} vers {num}.`
- Cancelled: `Transfert annulé.`

Note: `amt` in `transfer.ts` is the string from `segments[2]`; convert with `Number(segments[2])` before passing to `formatFcfa`.

The phrase `"Transfert confirmé"` appears **only** in the success branch (Req 6.9, 6.10, 12.4).

### `menus/bus.ts` (option 3)

| `segments.length` | Action |
|---|---|
| 1 | CON: list available routes from `BUS_ROUTES` |
| 2 | Look up `BUS_ROUTES.find(r => r.id === segments[1])`; found → END with departures; not found → END error |

### `menus/pharmacy.ts` (option 4)

| `segments.length` | Action |
|---|---|
| 1 | CON: list cities from `PHARMACIES` |
| 2 | Look up `PHARMACIES.find(c => c.id === segments[1])`; found → END with pharmacy list; not found → END error |

### `menus/ai-stub.ts` (option 0)

| `segments.length` | Action |
|---|---|
| 1 | CON: `Entrez votre demande:` |
| 2 | END: `Service IA disponible prochainement.` |

## Data Models

### `data/accounts.ts`

```ts
export const MOCK_ACCOUNT = {
  balance: 25_000, // FCFA
};
```

A single mock account; `transfer.ts` imports `MOCK_ACCOUNT.balance` for all validation.

### `data/bus-schedules.ts`

```ts
export type BusRoute = {
  id: string;
  label: string;
  departures: string[]; // "HH:MM" format
};

export const BUS_ROUTES: BusRoute[] = [
  { id: '1', label: 'Lomé – Kara',    departures: ['06:00', '09:00', '14:00'] },
  { id: '2', label: 'Lomé – Kpalimé', departures: ['07:30', '11:00', '16:00'] },
];
```

Route selection is by `id` matching `segments[1]` (1-indexed, matches the menu numbering shown to the user).

### `data/pharmacies.ts`

```ts
export type Pharmacy = {
  name: string;
  address: string;
};

export type CityPharmacies = {
  id: string;
  city: string;
  pharmacies: Pharmacy[];
};

export const PHARMACIES: CityPharmacies[] = [
  {
    id: '1',
    city: 'Lomé',
    pharmacies: [{ name: 'Pharmacie du Port', address: 'Bd du Mono' }],
  },
  {
    id: '2',
    city: 'Kara',
    pharmacies: [{ name: 'Pharmacie Centrale', address: 'Av. Tchamba' }],
  },
  {
    id: '3',
    city: 'Kpalimé',
    pharmacies: [{ name: 'Pharmacie de la Paix', address: 'Rue du Marché' }],
  },
];
```

City selection is by `id` matching `segments[1]`.

### Internal type: `RespondFn`

Passed into every handler so they never call `respond` from a different module.

```ts
type RespondFn = (type: 'CON' | 'END', body: string) => UssdResponse;
```

Defined and exported from `respond.ts`; imported by `router.ts` and all menu handlers.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Type validity

*For any* string `text`, `handleUssd({ text })` SHALL return a `UssdResponse` where `type` is exactly `"CON"` or exactly `"END"`.

**Validates: Requirements 1.1, 2.1, 12.1**

### Property 2: Length invariant

*For any* string `text`, `handleUssd({ text })` SHALL return a `UssdResponse` where `` `${type} ${body}`.length `` is at most 182 characters.

**Validates: Requirements 2.2, 12.2**

### Property 3: No-throw guarantee

*For any* string `text` — including empty string, non-ASCII Unicode, arbitrarily long strings, and strings containing only `"*"` characters — calling `handleUssd({ text })` SHALL complete without throwing an exception.

**Validates: Requirements 1.4, 1.5, 12.3**

### Property 4: Transfer-safety (strengthened)

*For any* string `text`, if `handleUssd({ text })` returns `{ type: 'END', body }` where `body` contains the exact phrase `"Transfert confirmé"`, then ALL of the following SHALL hold simultaneously: (a) `text.split('*')` has exactly 4 elements; (b) the first element is `"2"`; (c) the second element matches `/^\d{8}$/`; (d) the third element matches `/^[1-9]\d*$/` and its numeric value is ≤ `MOCK_ACCOUNT.balance`; (e) the fourth element is `"1"`.

**Validates: Requirements 6.9, 6.10, 12.4**

### Property 5: Determinism

*For any* string `text`, calling `handleUssd({ text })` twice in succession SHALL return structurally equal `UssdResponse` objects — same `type` and same `body`.

**Validates: Requirements 1.3, 12.5**

### Property 6: GSM character-set compliance

*For any* string `text`, `handleUssd({ text })` SHALL return a `UssdResponse` where every character in `body` belongs to the GSM 03.38 Basic Character Set or its extension table. Specifically, `body` SHALL NOT contain: `ê`, `ô`, `â`, `î`, `û`, `ë`, `ï`, `ç` (lowercase), Unicode arrows, narrow no-break space (U+202F), typographic quotes, or emoji.

**Validates: Requirements 12.8**

## Error Handling

### Strategy overview

There are two distinct error boundaries:

1. **`respond()` — length guard** (throws): Any handler that would produce a response body causing the full string to exceed 182 characters triggers a throw inside `respond()`. This is an internal contract violation, not a user input error.

2. **`handleUssd()` — outer catch** (never throws): Wraps the entire `router` call. Any unhandled exception — whether from `respond()`'s length guard or any other unexpected error — is caught and replaced with a safe technical error response.

```
handleUssd()
└─ try
   └─ router(text)
      ├─ respond() throws → caught by handleUssd → { END, 'Erreur technique. Réessayez.' }
      └─ any other throw  → caught by handleUssd → { END, 'Erreur technique. Réessayez.' }
```

### User-input error handling (not exceptions)

These are not thrown errors — they are normal `respond('END', ...)` returns from within handlers:

| Error condition | Response |
|---|---|
| Unknown root option | `END Choix invalide.` |
| Segment count exceeds max depth | `END Choix invalide.` |
| Transfer: invalid recipient number | `END Numéro invalide. Transfert annulé.` |
| Transfer: invalid amount format | `END Montant invalide. Transfert annulé.` |
| Transfer: amount exceeds balance | `END Solde insuffisant. Transfert annulé.` |
| Transfer: confirmation reply ≠ `"1"` | `END Transfert annulé.` |
| Bus: unknown route selection | `END` with French error message |
| Pharmacy: unknown city selection | `END` with French error message |

### Constraint: `respond()` must never be called with a body that would exceed the limit

Each handler is responsible for keeping its `body` strings short enough that `${type} ${body}` fits within 182 characters. The 182-char throw in `respond()` is a safety net for bugs during development, not a routine path.

## Testing Strategy

### Framework

**Vitest** + **fast-check** in `packages/ussd-core/tests/`.

### Property-based tests (`tests/property.test.ts`)

Three arbitraries verify all five correctness properties. Each property test runs a minimum of 100 iterations (fast-check default: 100).

**Arbitrary 1 — unrestricted**:
```ts
const anyText = fc.string(); // empty, long, Unicode, symbols, all of it
```

**Arbitrary 2 — structured realistic**:
```ts
const realisticText = fc.array(
  fc.oneof(
    fc.constantFrom('0', '1', '2', '3', '4'),          // root menu options
    fc.stringMatching(/^\d{8}$/),                        // valid Togolese numbers
    fc.stringMatching(/^\d{1,7}$/).filter(s => s.length !== 8), // wrong-length digits
    fc.stringMatching(/^[1-9]\d*$/),                     // valid amounts
    fc.constantFrom('0', '-1', '00', 'abc'),             // invalid amounts
    fc.integer({ min: MOCK_ACCOUNT.balance + 1, max: 999_999 }).map(String), // over-balance
    fc.constantFrom('1', '2'),                           // confirmation replies
    fc.string(),                                         // random noise
  ),
  { minLength: 0, maxLength: 6 },
).map(segs => segs.join('*'));
```

**Arbitrary 3 — transfer flow**:
```ts
const validNum  = fc.stringMatching(/^\d{8}$/);
const invalidNum = fc.oneof(
  fc.stringMatching(/^\d{1,7}$/),          // too short
  fc.stringMatching(/^\d{9,}$/),           // too long
  fc.string().filter(s => !/^\d{8}$/.test(s)), // non-digit or wrong length
);
const validAmt  = fc.integer({ min: 1, max: MOCK_ACCOUNT.balance }).map(String);
const overAmt   = fc.integer({ min: MOCK_ACCOUNT.balance + 1, max: 999_999 }).map(String);
const invalidAmt = fc.constantFrom('0', '-1', '00', 'abc', '');
const reply     = fc.oneof(fc.constant('1'), fc.constant('2'), fc.string());

// Full 4-segment tuple — represents a complete transfer attempt
const transferTuple = fc.tuple(
  fc.constant('2'),
  fc.oneof(validNum, invalidNum),
  fc.oneof(validAmt, overAmt, invalidAmt),
  reply,
);

// Prefixes: 1 to 4 segments (covers all steps of the flow)
const transferFlow = fc.oneof(
  fc.constant('2'),                                        // 1 segment
  fc.tuple(fc.constant('2'), fc.oneof(validNum, invalidNum))
    .map(segs => segs.join('*')),                          // 2 segments
  fc.tuple(fc.constant('2'), fc.oneof(validNum, invalidNum), fc.oneof(validAmt, overAmt, invalidAmt))
    .map(segs => segs.join('*')),                          // 3 segments
  transferTuple.map(segs => segs.join('*')),               // 4 segments
);
```

Both arbitraries run the same five assertions in a single parameterised loop:

```ts
for (const [label, arb] of [
  ['unrestricted', anyText],
  ['structured',   realisticText],
  ['transferFlow', transferFlow],
] as const) {
  test(`all five properties hold — ${label} arbitrary`, () => {
    fc.assert(fc.property(arb, (text) => {
      const r = handleUssd({ text });

      // Property 1 — type validity
      // Feature: ussd-session-engine, Property 1: type validity
      expect(['CON', 'END']).toContain(r.type);

      // Property 2 — length invariant
      // Feature: ussd-session-engine, Property 2: length invariant
      expect(`${r.type} ${r.body}`.length).toBeLessThanOrEqual(182);

      // Property 3 — no-throw (reaching this line proves it)
      // Feature: ussd-session-engine, Property 3: no-throw guarantee

      // Property 4 — transfer-safety (strengthened)
      // Feature: ussd-session-engine, Property 4: transfer-safety
      if (r.type === 'END' && r.body.includes('Transfert confirmé')) {
        const segs = text.split('*');
        expect(segs).toHaveLength(4);
        expect(segs[0]).toBe('2');
        expect(segs[1]).toMatch(/^\d{8}$/);
        expect(segs[2]).toMatch(/^[1-9]\d*$/);
        expect(Number(segs[2])).toBeLessThanOrEqual(MOCK_ACCOUNT.balance);
        expect(segs[3]).toBe('1');
      }

      // Property 5 — determinism
      // Feature: ussd-session-engine, Property 5: determinism
      expect(handleUssd({ text })).toEqual(r);

      // Property 6 — GSM character-set compliance
      const FORBIDDEN_PATTERN = /[êôâîûëïç]|[\u2192\u2190\u21D2]|\u202F|[\u201C\u201D\u2018\u2019]/u;
      expect(r.body).not.toMatch(FORBIDDEN_PATTERN);
    }));
  });
}
```

**Positive-case test** (separate from the five-property loop, verifies the forward direction of Property 4):

```ts
test('transfer success appears when and only when all four parts are valid and reply is "1"', () => {
  fc.assert(
    fc.property(
      validNum,
      fc.integer({ min: 1, max: MOCK_ACCOUNT.balance }).map(String),
      (num, amt) => {
        const text = `2*${num}*${amt}*1`;
        const r = handleUssd({ text });
        expect(r.type).toBe('END');
        expect(r.body).toContain('Transfert confirmé');
      },
    ),
  );
});
```

This positive-case test proves that a valid transfer with reply `"1"` always produces "Transfert confirmé". The five-property loop only tests the negative direction — that "Transfert confirmé" implies validity.

### Unit tests

Unit tests focus on specific examples, edge cases, and error conditions that property tests don't target by construction.

| File | Covers |
|---|---|
| `tests/balance.test.ts` | Req 5: happy path (`"1"`), segment guard on `"1*x"` |
| `tests/transfer.test.ts` | Req 6: all 10 acceptance criteria — entry, valid/invalid number, valid/invalid amount, over-balance, confirmation, cancellation, re-validation at step 4; positive-case transfer success also covered by the `transferFlow` arbitrary and positive-case `fc.property` in `property.test.ts` |
| `tests/bus.test.ts` | Req 7: route listing, valid route selection, unknown route |
| `tests/pharmacy.test.ts` | Req 8: city listing, valid city, unknown city |
| `tests/property.test.ts` | Req 12: all three arbitraries (`anyText`, `realisticText`, `transferFlow`), all five properties, plus the positive-case transfer success test |

A `router.test.ts` (or section within balance/transfer tests) covers:
- Empty text → main menu (Req 3.1, 3.2)
- Unrecognised root option → END error (Req 3.3)
- Segment count guard per option (Req 4)

**Balance checks for all tests with numbers**: the mock balance is `25_000` FCFA. Transfer tests must include:
- Amount `= 25000` (at limit — valid)
- Amount `= 25001` (over limit — insufficient balance)
- Amount `= 0` (invalid format)
- Amount `= -1` (invalid format)
- Amount `= "25000abc"` (invalid format)

### CI gate

`pnpm test` runs `vitest run` across all packages. The property test suite is a hard gate: any failure blocks deploy.
