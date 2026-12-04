# USSD Reborn

**A 1990s technology, still alive in Africa, resurrected with AI.**

[![CI](https://github.com/primero0777/ussd-reborn/actions/workflows/ci.yml/badge.svg)](https://github.com/primero0777/ussd-reborn/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

Live demo: **https://ussd-reborn-omega.vercel.app**
Demo video: **https://youtu.be/SmTy61kDwQc**

Built for **Kiroween 2026**, category **Resurrection**.

---

## The problem

USSD is the `*code#` menu system that phones have supported since the 1990s. In most of the world it is forgotten. In Africa it is everywhere: Sub-Saharan Africa had 1.2 billion mobile money accounts in 2025 (GSMA, State of the Industry Report on Mobile Money 2026), and USSD is still the channel most providers offer, because it works on any phone, without internet or a smartphone.

But USSD menus are rigid: numbered options, no help, no understanding of what the user actually wants.

## What USSD Reborn does

USSD Reborn brings USSD back to life in two ways.

1. **A faithful USSD service.** Dial `*369#` on a 2000s feature phone, rebuilt in the browser:
   - `1` Solde (balance)
   - `2` Envoyer (send money, with an explicit confirmation step)
   - `3` Horaires bus (bus times, Lome to Kara or Kpalime)
   - `4` Pharmacies de garde (on-duty pharmacies)

   Menus are in French, like real services in Togo. All data is mock data.

2. **An AI assistant behind a star code.** Dial `*369*0#` and ask a question in plain language, typing on the keypad with T9 multi-tap, like an old phone. Gemini answers from the service data, in under 182 GSM characters. If the AI is unavailable, a keyword fallback still answers. The AI can never move money: transfers always go through the confirmation flow.

### Try it in 30 seconds

| What | How |
|---|---|
| Balance | Dial `*369#`, Call, then `1`, Call |
| Send money | `*369#`, `2`, `70123456`, `5000`, then `1` to confirm |
| Bus to Kara | `*369#`, `3`, `1` |
| AI mode | `*369*0#`, then type a question (keypad T9 or PC keyboard) |

Or use the **Quick demos** buttons next to the phone. Open the **Under the hood** panel to watch each raw USSD request and reply.

Menu legend: `Solde` = Balance, `Envoyer` = Send money, `Horaires bus` = Bus times, `Pharmacies` = On-duty pharmacies, `Assistant IA` = AI assistant.

## It speaks the real protocol

- **Stateless**, like real USSD: every request carries the full input history (`text = "2*70123456*5000*1"`). No session is stored on the server.
- **Real gateway format**: `POST /api/ussd` accepts the Africa's Talking fields (`sessionId`, `serviceCode`, `phoneNumber`, `text`), form-encoded or JSON, and replies in `text/plain` with `CON ...` or `END ...`.
- **Network constraints enforced**: every reply is at most 182 characters and uses only the GSM 03.38 basic character set, so it would render on any handset.

## Architecture

```mermaid
flowchart LR
  Phone["Feature phone UI<br/>(React + Vite)"] -->|"POST /api/ussd<br/>text=2*70123456*5000"| API["Vercel function<br/>/api/ussd"]
  Gateway["USSD gateway<br/>(Africa's Talking format)"] -.->|same contract| API
  API --> Core["ussd-core<br/>pure, stateless engine"]
  Core -->|"*369*0# only"| AI["Injected AI function"]
  AI --> Gemini["Gemini REST API"]
  AI -.->|"error or timeout"| Fallback["Keyword fallback<br/>(pure, in core)"]
  Core -->|"CON / END<br/>max 182 GSM chars"| API
```

| Package | Role |
|---|---|
| `packages/ussd-core` | Pure TypeScript engine: menus, routing, validation, GSM sanitizer, AI fallback. No network, no runtime dependency. |
| `api` | Vercel serverless function. Parses gateway requests, injects the Gemini client, bundled with esbuild for production. |
| `web` | React + Vite feature-phone simulator: keypad with T9, LCD screen, DTMF tones, Under the hood panel, quick demos. |

## How I used Kiro

I built USSD Reborn **spec-first** with Kiro. Everything is in [`/.kiro`](.kiro).

### Three specs

| Spec | What it covers |
|---|---|
| `ussd-session-engine` | The stateless USSD engine and its correctness properties |
| `phone-simulator` | The gateway-compatible API and the browser phone |
| `ai-assistant` | The AI mode, the sanitizer, the fallback and the safety rules |

Each one went through requirements, design and tasks, with my review between each step. Writing requirements caught real bugs before any code existed. The best example: re-prompting after an invalid input breaks a stateless protocol, because the gateway appends every input and shifts all later segments. The spec was corrected to always end the session with `END` on a mid-flow error.

### Steering docs

`product.md`, `structure.md` and `tech.md` encode the non-negotiable rules: 182 characters, `CON`/`END`, stateless backend, French on screen, GSM characters only, mock data only. Kiro applied them across all three specs. For example, it replaced an en dash in "Lome - Kara" because it is not a GSM character.

### Property-based testing

fast-check verifies invariants on thousands of random inputs, including arbitrary Unicode strings:

- every reply is `CON` or `END`
- every reply is at most 182 characters
- the engine never throws
- "Transfert confirme" only appears after a valid confirmed transfer
- the engine is deterministic
- every reply uses only GSM characters
- the AI path never confirms a transfer, whatever the model returns
- T9 multi-tap encoding and decoding round-trip

### Agent hooks

`run-core-tests-on-save` runs the engine test suite every time a core file is saved, so a broken property shows up immediately.

### Spec-driven vs vibe coding

I used **specs** for everything with rules that matter (protocol, money, AI safety) and **vibe coding** for fast, visual iteration (layout, phone look, Halloween boot screen, accessibility fixes). Specs gave traceability and caught design bugs early. Vibe coding was faster when the result was something to look at rather than something to prove.

### Moments where Kiro made the difference

- It guarded a lookup table with `Object.hasOwn` after realizing that inputs like `constructor` or `__proto__` would hit the object prototype.
- It found that `gemini-2.5-flash` was deprecated in the docs and switched to a current model.
- It noticed that the planned sanitizer order would have turned every `e` with an accent into a plain `e`, and fixed the order.
- When production failed with `ERR_MODULE_NOT_FOUND` while local dev worked, we traced it through the Vercel logs to raw TypeScript being loaded at runtime. The fix bundles the function with esbuild, and a new `smoke:api` test now loads the bundle exactly like Vercel does, in CI.

## Run it locally

Requirements: Node.js 20+ and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5173 (API served by a Vite middleware, no Vercel login)
pnpm test       # all test suites
pnpm build      # web build + API bundle
pnpm smoke:api  # loads the production API bundle like Vercel does
```

AI mode (optional): create a `.env` file at the repository root:

```
GEMINI_API_KEY=your_key
```

Without a key, the keyword fallback answers.

## What's next

- Plug the API into a real USSD short code (it already speaks the Africa's Talking gateway format)
- A PIN step before confirming transfers
- Ewe, Togo's local language (this needs UCS-2 encoding, which limits messages to 70 characters)

## Built with

TypeScript, React, Vite, Node.js, Vercel, Gemini API, Vitest, fast-check, esbuild, pnpm, Kiro.

## License

[MIT](LICENSE). Made in Lome, Togo, by Ephraim NATO.
