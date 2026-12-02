# Product — USSD Reborn

## What it is
A browser-based feature-phone simulator that resurrects USSD, the 1990s `code#` menu technology still in daily use across Africa for mobile money and essential services. Built as a **Kiroween 2026 "Resurrection"** entry.

The user sees a phosphor-green LCD inside a rendered feature phone. They dial **`*369#`** and navigate classic numbered menus using the keypad. Every interaction feels like a real USSD session: short, stateless, text-only.

## Menu tree (`*369#`)
```
1. Solde          → shows mock account balance
2. Transfert      → send money (requires explicit confirmation step)
3. Horaires bus   → routes: Lomé – Kara – Kpalimé (mock timetables)
4. Pharmacies     → on-duty pharmacies (mock, by city/time)
0. Assistant IA   → AI mode stub (see below)
```

All data is **mock**. No real financial transactions, no real pharmacy database.

## AI mode stub (`*369*0#`)
Selecting `0` from the root menu enters the AI mode stub. The user is prompted for a free-text French request; the stub responds `END Service IA disponible prochainement.` until the AI agent feature is implemented. The entry point is reserved but does not block the core menus.

## Protocol rules (non-negotiable)
- Every response is **≤ 182 characters** (prefix included).
- Every response starts with either `CON ` (session continues, show menu) or `END ` (session terminates).
- The backend is **stateless**: the Africa's Talking gateway sends `{ sessionId, serviceCode, phoneNumber, text }`. The `text` field is `""` on first dial and the `*`-joined user inputs on subsequent steps — the service code is never included in `text`. No server-side session storage.
- Money transfers require an **explicit confirmation step** — the user must reply with `1` to confirm; any other reply cancels. This applies even to mock data.
- **French first**: all menu text, errors, and confirmations are in French. English is never shown to the end user.
- Phone numbers are Togolese format: exactly 8 digits (e.g. `90123456`, `70123456`). An invalid number returns a French error and keeps the session open (`CON`).

## Tone and aesthetic
Halloween / resurrection theme. The boot screen shows `PAS DE SIGNAL...` for half a second, then `LINK RESTORED` flickering in phosphor green like an old screen powering back on. The UI evokes a battered Nokia-era phone, not a modern smartphone. Delight lives in the fidelity of the simulation, not in animations or gradients.

No shadows or gradients, with exactly two visual exceptions, both on the LcdScreen only: a light phosphor glow (green `text-shadow`) on its text, and subtle static CRT scanlines over the screen. The only animations are the cursor blink, the loading dots and the boot sequence, and all are disabled when the user asks for reduced motion (see `tech.md`, Styling).

## Success criteria
1. A user can complete a full balance check, money transfer (with confirmation), bus schedule lookup, and pharmacy lookup from the browser without reading any documentation.
2. Every USSD response passes the ≤182-char and CON/END prefix checks automatically in CI.
3. The core logic (`packages/ussd-core`) runs without any browser or HTTP dependency.
