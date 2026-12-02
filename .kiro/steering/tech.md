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
One Vercel serverless function, `/api/ussd`, written in TypeScript in `api/_src/ussd.ts`. It:
1. Rejects any method other than POST with 405 and `Allow: POST`.
2. Parses the POST body, form-encoded or JSON: `{ sessionId: string, serviceCode: string, phoneNumber: string, text: string }` (Africa's Talking gateway format). A malformed body gives 400, an unsupported content type gives 415.
3. Calls `handleUssd({ text })` from `ussd-core`.
4. Returns HTTP 200, `Content-Type: text/plain; charset=utf-8`, body `` `${type} ${body}` ``.

No session state is stored. No environment variables are read for mock data.

### Deployment bundle
The deployed function is not the TypeScript source. `pnpm build` bundles `api/_src/ussd.ts` together with `ussd-core` into a single ESM file, `api/_build/ussd.mjs` (Vite SSR build, config in `web/vite.api.config.ts`). The committed entry `api/ussd.js` re-exports it. This is required because the Vercel Node runtime cannot resolve `ussd-core`'s raw `.ts` exports or extensionless ESM imports. Details and rules: see "API bundling" in `structure.md`.

`scripts/smoke-api.mjs` (`pnpm smoke:api`) loads `api/ussd.js` with plain Node ESM after the build, with no Vite and no TypeScript loader, to catch runtime module-resolution errors before deploy.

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
- No shadows or gradients, with exactly two allowed visual exceptions, both limited to the LcdScreen:
  - **Phosphor glow**: a light green `text-shadow` on LcdScreen text (including the boot text).
  - **CRT scanlines**: a subtle, static scanline overlay on the screen (a `repeating-linear-gradient` on a non-interactive pseudo-element is the allowed way to draw it).
  No other `box-shadow`, `text-shadow` or gradient anywhere.
- No animations beyond the cursor blink, the loading dots (Exécution du code USSD... with scrolling dots while a request is in flight) and the boot sequence (`PAS DE SIGNAL...` then a flickering `LINK RESTORED`, 3 seconds max in total). The scanlines never move.
- Respect `prefers-reduced-motion: reduce`: disable every animation (cursor blink, loading dots and boot flicker). The boot texts still appear statically, and the loading dots stay fixed at ....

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
GitHub Actions (`.github/workflows/ci.yml`) runs, in order: `pnpm check:manifests`, `pnpm lint`, `pnpm build` (which also builds the API bundle), `pnpm smoke:api`, then `pnpm test`. Any failure fails the job and blocks deploy. The property test is a hard gate.

## Dev commands (package.json)
```
pnpm dev              # Vite dev server; /api/ussd served in-process from api/_src (no Vercel CLI)
pnpm test             # vitest run (all packages)
pnpm test:watch       # vitest watch
pnpm build            # tsc --noEmit + vite build for web, tsc --noEmit for api, then the API bundle (api/_build/ussd.mjs)
pnpm smoke:api        # after build: load api/ussd.js with plain Node and check 405 / CON / END
pnpm lint             # tsc --noEmit in every package (no ESLint installed)
pnpm check:manifests  # fail if any package.json lists a DB client or auth library
```

## Dependency rules
- Shared types live in `packages/ussd-core` and are imported by both `/web` and `/api`. Do not duplicate them.
- Do not add a database client. Mock data is static JSON or inline objects in `ussd-core`.
- Do not add an auth library. There is no authentication in this project.
