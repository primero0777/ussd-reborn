# Structure — USSD Reborn

## Monorepo layout

```
ussd-reborn/
├── .kiro/
│   ├── steering/           # these docs
│   ├── specs/              # feature specs
│   └── hooks/              # Kiro automation hooks
├── .github/
│   └── workflows/
│       └── ci.yml          # vitest run gate
├── api/                    # Vercel serverless functions
│   ├── ussd.ts             # POST /api/ussd — main handler
│   └── tsconfig.json
├── web/                    # React + Vite frontend
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── PhoneShell.tsx
│   │   │   ├── LcdScreen.tsx
│   │   │   ├── Keypad.tsx
│   │   │   ├── BootScreen.tsx
│   │   │   └── UssdSession.tsx
│   │   ├── hooks/
│   │   │   └── useUssdSession.ts   # dial state, API calls, response history
│   │   ├── styles/
│   │   │   └── phone.css           # or Tailwind config
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── vite.config.ts
│   └── tsconfig.json
├── packages/
│   └── ussd-core/          # pure TS, no runtime deps
│       ├── src/
│       │   ├── index.ts            # exports handleUssd()
│       │   ├── router.ts           # parses text, dispatches to handlers
│       │   ├── menus/
│       │   │   ├── balance.ts      # option 1
│       │   │   ├── transfer.ts     # option 2 (confirmation state machine)
│       │   │   ├── bus.ts          # option 3
│       │   │   ├── pharmacy.ts     # option 4
│       │   │   └── ai-stub.ts      # option 0 — *369*0# stub
│       │   ├── data/
│       │   │   ├── accounts.ts     # mock account balances
│       │   │   ├── bus-schedules.ts
│       │   │   └── pharmacies.ts
│       │   └── types.ts            # UssdRequest, UssdResponse, etc.
│       ├── tests/
│       │   ├── property.test.ts    # fast-check: all 5 properties
│       │   ├── balance.test.ts
│       │   ├── transfer.test.ts
│       │   ├── bus.test.ts
│       │   └── pharmacy.test.ts
│       ├── package.json
│       └── tsconfig.json
├── package.json            # pnpm workspace root
├── pnpm-workspace.yaml
├── vercel.json             # routes /api/* to serverless functions
└── tsconfig.base.json      # shared TS config extended by all packages
```

## Key conventions

### API request shape (Africa's Talking gateway format)
The API receives a POST body with these fields:

```ts
{
  sessionId:   string; // gateway-assigned session identifier
  serviceCode: string; // "*369#" or "*369*0#"
  phoneNumber: string; // caller's number
  text:        string; // "" on first dial; "*"-joined user inputs on subsequent steps
}
```

Only `text` is passed to `handleUssd`. The service code is **not** included in `text`.

### `text` field examples for a `*369#` session
- `""` — first dial, show main menu
- `"1"` — selected balance
- `"2"` — selected transfer, prompt for recipient
- `"2*90123456"` — entered Togolese number (8 digits), prompt for amount
- `"2*70123456*5000"` — entered amount, show confirmation prompt
- `"2*70123456*5000*1"` — confirmed, `END` success
- `"2*70123456*5000*2"` — cancelled, `END` cancellation message
- `"0"` — selected AI mode stub (`*369*0#`), prompt for free text
- `"0*besoin aide"` — AI stub reply: `END Service IA disponible prochainement.`

### Response format
```ts
// Always compose with this helper, never build the string manually
function respond(type: 'CON' | 'END', body: string): UssdResponse {
  const full = `${type} ${body}`;
  if (full.length > 182) throw new Error(`USSD response exceeds 182 chars: ${full.length}`);
  return { type, body };
}

// handleUssd wraps everything — it never throws to the API layer
export function handleUssd(req: UssdRequest): UssdResponse {
  try {
    return router(req.text);
  } catch {
    return { type: 'END', body: 'Erreur technique. Réessayez.' };
  }
}
```

### Phone number validation
Togolese numbers are exactly 8 digits (`/^\d{8}$/`). If the user enters anything else during a transfer flow, respond with a `CON` error and re-prompt:

```
CON Numéro invalide.
Entrez un numéro togolais (8 chiffres):
```

### Transfer error cases
- **Invalid number**: re-prompt with `CON` (see above).
- **Insufficient balance**: `END Solde insuffisant. Transfert annulé.`
- **Cancelled** (user replies anything other than `1` at confirmation): `END Transfert annulé.`
- **Confirmed** (user replies `1`): `END Transfert de {amount} FCFA vers {number} confirmé.`

### AI mode stub (`*369*0#`)
Option `0` at the root menu is reserved for the AI agent feature. In `router.ts`, when `text` starts with `"0"`:

- `"0"` → `CON Entrez votre demande:`
- `"0*<anything>"` → `END Service IA disponible prochainement.`

This stub is in `menus/ai-stub.ts`.

### File naming
- React components: `PascalCase.tsx`
- Hooks: `camelCase.ts` with `use` prefix
- Core modules: `kebab-case.ts`
- Test files: mirror source file name + `.test.ts`

### Language
All user-visible strings in `packages/ussd-core/src/menus/` and `src/data/` are **French**. No English strings reach the LCD. Code identifiers, comments, and documentation are English.

### Mock data
Mock data lives only in `packages/ussd-core/src/data/`. It is static — no fetch, no file I/O. If richer mock scenarios are needed, add them to these files, not to the API layer.
