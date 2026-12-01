# Tech — USSD Reborn

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React + Vite | TypeScript strict mode |
| Backend | Node.js + TypeScript | Vercel serverless functions (`/api`) |
| Core logic | `packages/ussd-core` | Pure TS, zero runtime deps |
| Testing | Vitest + fast-check | Unit + property-based |
| Deployment | Vercel | Frontend static + API functions in one project |

## `packages/ussd-core`
The state machine lives here. It is the only place that knows about menus, routing, and the USSD protocol rules. It must have:
- **No** browser globals (`window`, `document`).
- **No** HTTP client calls.
- **No** framework imports.

The core exports a single pure function:

```ts
// packages/ussd-core/src/index.ts
export function handleUssd(req: UssdRequest): UssdResponse;

type UssdRequest = {
  text: string; // "" on first dial; "*"-joined user inputs on subsequent steps (no service code)
};

type UssdResponse = {
  type: 'CON' | 'END';
  body: string; // combined with type prefix, total ≤ 182 chars
};
```

`text` examples for a `*369#` session:
- `""` — first dial, show main menu
- `"1"` — selected balance
- `"2"` — selected transfer, prompt for recipient
- `"2*90123456"` — entered recipient number, prompt for amount
- `"2*90123456*5000"` — entered amount, show confirmation prompt
- `"2*90123456*5000*1"` — confirmed, END success
- `"0"` — selected AI mode stub, prompt for free text
- `"0*bonjour"` — AI mode stub reply

Option `0` at the root is the AI mode stub (`*369*0#`). It prompts for free text and responds `END Service IA disponible prochainement.` until implemented.

`handleUssd` **never throws**. It wraps all internal logic in try/catch and returns `END Erreur technique. Réessayez.` on any unexpected error. Only the internal `respond()` helper throws (at the boundary where a response would exceed 182 chars), and that throw is caught by `handleUssd`.

## API (`/api`)
Vercel serverless functions, TypeScript. Each function:
1. Parses the POST body: `{ sessionId: string, serviceCode: string, phoneNumber: string, text: string }` (Africa's Talking gateway format).
2. Calls `handleUssd({ text })` from `ussd-core`.
3. Returns `{ type, body }` as JSON.

No session state is stored. No environment variables are read for mock data.

## Frontend (`/web`)
React + Vite. Key components:
- `<PhoneShell>` — the outer phone body, keypad, screen bezel.
- `<LcdScreen>` — phosphor-green monospace text display, blinking cursor.
- `<Keypad>` — 0–9, `*`, `#`, call/end keys.
- `<BootScreen>` — "LINK RESTORED" splash, shown once on mount.
- `<UssdSession>` — manages dial input, calls the API, renders responses.

The frontend **never** implements USSD logic directly. All routing decisions come from the API.

## Styling
- Tailwind CSS or plain CSS modules — pick one and stay consistent.
- Colour palette: `#0f0f0f` body, `#1a2e1a` screen background, `#39ff14` (or similar phosphor green) for text.
- Font: a monospace bitmap-style font (e.g. `Courier New` or a web font like `Share Tech Mono`).
- No shadows, gradients, or animations beyond cursor blink and boot sequence.

## Testing

### Property-based (fast-check + Vitest)
Run against `handleUssd` with **any string** as `text` — empty, letters, `"***"`, very long, random Unicode. The generator does not need to produce valid dial paths. Every response must satisfy all five properties:

1. `response.type === 'CON' || response.type === 'END'`
2. `` `${response.type} ${response.body}`.length <= 182 ``
3. `handleUssd` never throws for any input (including `throw`-triggering internal errors)
4. A transfer success message appears **only** when the last `*`-segment of a transfer flow is `"1"` — no other input produces it
5. Same `text` input always returns the same `type` and `body` (determinism)

```ts
// packages/ussd-core/tests/property.test.ts (sketch)
import fc from 'fast-check';
import { handleUssd } from '../src';

const anyText = fc.string(); // unrestricted — empty, long, symbols, all of it

test('all five properties hold for any text', () => {
  fc.assert(fc.property(anyText, (text) => {
    const r = handleUssd({ text });

    // 1. valid type
    expect(['CON', 'END']).toContain(r.type);

    // 2. length
    expect(`${r.type} ${r.body}`.length).toBeLessThanOrEqual(182);

    // 3. never throws — asserted by reaching this line

    // 4. transfer success only on explicit confirmation
    const isTransferSuccess = r.type === 'END' && r.body.includes('confirmé'); // adjust to actual French
    const segments = text.split('*');
    if (isTransferSuccess) {
      expect(segments[0]).toBe('2');
      expect(segments[segments.length - 1]).toBe('1');
    }

    // 5. determinism
    const r2 = handleUssd({ text });
    expect(r2).toEqual(r);
  }));
});
```

### Unit tests
- Full happy paths: balance, transfer with confirmation, transfer cancellation, bus schedule, pharmacy.
- Error paths: invalid menu choice, malformed input, mid-flow drop, invalid phone number format (non-8-digit, letters), **insufficient balance**.
- Boundary: exactly 182-character response bodies.

### CI
GitHub Actions (or Vercel's build pipeline): `vitest run` must pass before any deploy. The property test is a hard gate.

## Dev commands (expected, establish in package.json)
```
pnpm dev          # starts Vite dev server + local API (via vercel dev)
pnpm test         # vitest run (all packages)
pnpm test:watch   # vitest watch
pnpm build        # vite build + tsc for api
pnpm lint         # eslint + tsc --noEmit
```

## Dependency rules
- Shared types live in `packages/ussd-core` and are imported by both `/web` and `/api`. Do not duplicate them.
- Do not add a database client. Mock data is static JSON or inline objects in `ussd-core`.
- Do not add an auth library. There is no authentication in this project.
