# Implementation Plan: ussd-session-engine

## Overview

Implement the pure TypeScript `packages/ussd-core` state machine that powers the `*369#` USSD service. Each task builds strictly on the previous one — no task depends on a module not yet built. All user-visible strings are French and GSM 7-bit safe. The only no-throw guarantee surface is the try/catch in `index.ts`.

## Tasks

- [x] 1. Scaffold the `packages/ussd-core` package
  - [x] 1.1 Create `packages/ussd-core/package.json` with name `ussd-core`, `"type": "module"`, `exports` pointing to `./src/index.ts`, and dev-dependencies `vitest` and `fast-check`
    - Declare `"scripts": { "test": "vitest run", "test:watch": "vitest" }`
    - _Requirements: 10.4, 10.5, 11.2_
  - [x] 1.2 Create `packages/ussd-core/tsconfig.json` extending `../../tsconfig.base.json` with `strict: true` and `moduleResolution: "bundler"`
    - _Requirements: 10.4, 10.5_
  - [x] 1.3 Create `packages/ussd-core/vitest.config.ts` enabling globals and pointing include to `tests/**/*.test.ts`
    - _Requirements: 12.6_

- [x] 2. Define canonical types in `src/types.ts`
  - [x] 2.1 Create `packages/ussd-core/src/types.ts` exporting `UssdRequest` (`{ text: string }`) and `UssdResponse` (`{ type: 'CON' | 'END'; body: string }`)
    - These are the only definitions; no other file in the monorepo may duplicate them
    - _Requirements: 11.1, 11.3_

- [x] 3. Implement `src/respond.ts` — the 182-char enforcement point
  - [x] 3.1 Create `packages/ussd-core/src/respond.ts` exporting `RespondFn` type and `respond(type, body)` function
    - Import only from `./types`; no other imports
    - Throw `Error` when `` `${type} ${body}`.length > 182 ``; otherwise return `{ type, body }`
    - _Requirements: 2.3, 2.4_

- [x] 4. Implement `src/format.ts` and its unit tests
  - [x] 4.1 Create `packages/ussd-core/src/format.ts` exporting `formatFcfa(amount: number): string`
    - Use ASCII space (U+0020) as thousands separator via regex `/\B(?=(\d{3})+(?!\d))/g`
    - Do NOT use `Intl.NumberFormat` or any locale-sensitive API
    - Apply `Math.trunc` before formatting
    - _Requirements: 2.2 (GSM 7-bit safe output)_
  - [x] 4.2 Create `packages/ussd-core/tests/format.test.ts` with unit tests
    - `formatFcfa(25000)` returns `"25 000 FCFA"`
    - `formatFcfa(1000)` returns `"1 000 FCFA"`
    - `formatFcfa(500)` returns `"500 FCFA"`
    - `formatFcfa(0)` returns `"0 FCFA"`
    - _Requirements: 2.2_

- [x] 5. Create mock data files
  - [x] 5.1 Create `packages/ussd-core/src/data/accounts.ts` exporting `MOCK_ACCOUNT = { balance: 25_000 }`
    - _Requirements: 5.3, 10.1_
  - [x] 5.2 Create `packages/ussd-core/src/data/bus-schedules.ts` exporting `BUS_ROUTES: BusRoute[]` with routes `id: '1'` (Lomé - Kara, 06:00/09:00/14:00) and `id: '2'` (Lomé - Kpalimé, 07:30/11:00/16:00); also export the `BusRoute` type
    - _Requirements: 7.4, 10.2_
  - [x] 5.3 Create `packages/ussd-core/src/data/pharmacies.ts` exporting `PHARMACIES: CityPharmacies[]` with cities Lomé (`id: '1'`), Kara (`id: '2'`), Kpalimé (`id: '3'`) each with one pharmacy; also export `Pharmacy` and `CityPharmacies` types
    - _Requirements: 8.4, 10.3_

- [x] 6. Implement `src/index.ts` — the public export surface and no-throw boundary
  - [x] 6.1 Create `packages/ussd-core/src/index.ts` exporting `handleUssd(req: UssdRequest): UssdResponse`
    - Wrap a call to `router(req.text)` in try/catch; on any catch return `{ type: 'END', body: 'Erreur technique. Réessayez.' }`
    - Re-export `UssdRequest` and `UssdResponse` from `./types`
    - Import `router` from `./router` — initially a stub that throws, replaced in task 7
    - _Requirements: 1.1, 1.4, 1.5, 2.4, 11.2_

- [x] 7. Implement `src/router.ts` — segment parsing, depth guard, dispatch, and main menu
  - [x] 7.1 Create `packages/ussd-core/src/router.ts` with `router(text: string): UssdResponse`
    - Split `text` on `'*'` to produce `segments[]`; `root = segments[0]`
    - Define `MAX_DEPTH`: `'': 1`, `'0': 2`, `'1': 1`, `'2': 4`, `'3': 2`, `'4': 2`
    - Apply segment count guard before dispatch: if `MAX_DEPTH[root] !== undefined && segments.length > MAX_DEPTH[root]` return `respond('END', 'Choix invalide.')`
    - Dispatch to `mainMenu`, `balance`, `transfer`, `bus`, `pharmacy`, `aiStub` or return `respond('END', 'Choix invalide.')`
    - Import `respond` from `./respond`; pass it into each handler as `RespondFn`
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 4.3_
  - [x] 7.2 Inline `mainMenu` function in `router.ts` returning the CON root menu (all five options: `1. Solde`, `2. Envoyer`, `3. Horaires bus`, `4. Pharmacies`, `0. Assistant IA`)
    - Use only French text and GSM 7-bit characters (no `→`, no U+202F, no typographic quotes)
    - _Requirements: 3.1, 3.2_
  - [x] 7.3 Create `packages/ussd-core/tests/router.test.ts` with unit tests
    - `""` → CON containing all five menu options
    - `"5"` (unrecognised root) → END with French error
    - `"1*5"` → END `'Choix invalide.'` (segment guard fires before balance handler)
    - `"2*1*2*3*4"` → END `'Choix invalide.'` (5 segments exceeds option 2 max depth of 4)
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 4.3_

- [x] 8. Write property-based tests in `tests/property.test.ts` (early gate)
  - [x] 8.1 Define the three fast-check arbitraries: `anyText` (`fc.string()`), `realisticText` (array of 0–6 segments from a realistic pool joined with `*`), and `transferFlow` (builds 1–4 segment transfer paths from `validNum`/`invalidNum`/`validAmt`/`overAmt`/`invalidAmt`/`reply`)
    - Import `MOCK_ACCOUNT` from `../src/data/accounts` for balance bounds in `realisticText` and `transferFlow`
    - _Requirements: 12.6, 12.7_
  - [x] 8.2 Write a parameterised loop over all three arbitraries that asserts all six correctness properties for each `text` sample
    - Property 1 (type validity): `expect(['CON', 'END']).toContain(r.type)` — Validates: Req 1.1, 2.1, 12.1
    - Property 2 (length invariant): `` expect(`${r.type} ${r.body}`.length).toBeLessThanOrEqual(182) `` — Validates: Req 2.2, 12.2
    - Property 3 (no-throw): reaching the assertion line proves it — Validates: Req 1.4, 1.5, 12.3
    - Property 4 (transfer-safety): if `r.type === 'END' && r.body.includes('Transfert confirmé')` assert `segments.length === 4`, `segments[0] === '2'`, `segments[1]` matches `/^\d{8}$/`, `segments[2]` matches `/^[1-9]\d*$/` and `Number(segments[2]) <= MOCK_ACCOUNT.balance`, `segments[3] === '1'` — Validates: Req 6.9, 6.10, 12.4
    - Property 5 (determinism): `expect(handleUssd({ text })).toEqual(r)` — Validates: Req 1.3, 12.5
    - Property 6 (GSM character-set): `expect(r.body).not.toMatch(FORBIDDEN_PATTERN)` where `FORBIDDEN_PATTERN = /[êôâîûëïç]|[\u2192\u2190\u21D2]|\u202F|[\u201C\u201D\u2018\u2019]/u` — Validates: Req 12.8
    - Rationale: property tests run before menu handlers are built — the five invariant properties must hold for any input, including inputs that go unrecognised. This catches regressions as each handler is added.
    - _Requirements: 12.6, 12.7, 12.8_

- [ ] 9. Implement `src/menus/balance.ts` and balance unit tests
  - [ ] 9.1 Create `packages/ussd-core/src/menus/balance.ts` exporting `balance(segments: string[], respond: RespondFn): UssdResponse`
    - Return `respond('END', \`Votre solde: ${formatFcfa(MOCK_ACCOUNT.balance)}.\`)`
    - Import `formatFcfa` from `../format` and `MOCK_ACCOUNT` from `../data/accounts`
    - _Requirements: 5.1, 5.2, 5.3_
  - [ ] 9.2 Create `packages/ussd-core/tests/balance.test.ts` with unit tests
    - `"1"` → END, body contains `"25 000 FCFA"` and `"Votre solde"`
    - `"1*x"` → END `'Choix invalide.'` (segment guard in router, not in handler)
    - _Requirements: 5.1, 5.2, 4.1_

- [ ] 10. Implement `src/menus/transfer.ts` and transfer unit tests
  - [ ] 10.1 Create `packages/ussd-core/src/menus/transfer.ts` exporting `transfer(segments: string[], respond: RespondFn): UssdResponse`
    - Branch on `segments.length`: 1 → prompt recipient; 2 → validate number; 3 → validate number + amount + balance check → confirmation CON; 4 → re-validate everything, `segments[3] === '1'` → success, else → cancel
    - Re-validation at step 4: re-derive correctness from scratch (stateless); do not assume prior steps were valid
    - Number validation: `/^\d{8}$/`; on failure at step 2 → `respond('END', 'Numéro invalide. Transfert annulé.')`
    - Amount validation: `/^[1-9]\d*$/`; on failure → `respond('END', 'Montant invalide. Transfert annulé.')`
    - Balance check: `Number(segments[2]) > MOCK_ACCOUNT.balance` → `respond('END', 'Solde insuffisant. Transfert annulé.')`
    - Confirmation prompt body: `Envoyer ${formatFcfa(amt)} a {num}?\n1. Confirmer\n2. Annuler`
    - Success body: `Transfert confirmé. ${formatFcfa(amt)} vers {num}.` — the exact phrase `"Transfert confirmé"` MUST appear here and NOWHERE else in the codebase
    - Cancel body: `Transfert annulé.`
    - Import `formatFcfa` from `../format`, `MOCK_ACCOUNT` from `../data/accounts`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10_
  - [ ] 10.2 Create `packages/ussd-core/tests/transfer.test.ts` with unit tests covering all ten acceptance criteria
    - `"2"` → CON, body prompts for recipient in French
    - `"2*70123456"` → CON, body prompts for amount in French
    - `"2*abc"` → END `'Numéro invalide. Transfert annulé.'`
    - `"2*7012345"` (7 digits) → END `'Numéro invalide. Transfert annulé.'`
    - `"2*701234567"` (9 digits) → END `'Numéro invalide. Transfert annulé.'`
    - `"2*70123456*5000"` → CON confirmation prompt containing amount and number
    - `"2*70123456*0"` → END `'Montant invalide. Transfert annulé.'`
    - `"2*70123456*-1"` → END `'Montant invalide. Transfert annulé.'`
    - `"2*70123456*25000abc"` → END `'Montant invalide. Transfert annulé.'`
    - `"2*70123456*25000"` (at limit) → CON confirmation prompt
    - `"2*70123456*25001"` (over limit) → END `'Solde insuffisant. Transfert annulé.'`
    - `"2*70123456*5000*1"` → END, body contains `"Transfert confirmé"`
    - `"2*70123456*5000*2"` → END `'Transfert annulé.'`
    - `"2*70123456*5000*0"` → END `'Transfert annulé.'` (non-"1" reply cancels)
    - Re-validation at step 4: `"2*abc*5000*1"` → END error (not success), proving step 4 re-validates
    - _Requirements: 6.1–6.10_
  - [ ]* 10.3 Write a positive-case `fc.property` test in `tests/transfer.test.ts` using `validNum` and `fc.integer({ min: 1, max: MOCK_ACCOUNT.balance }).map(String)` as arbitraries; assert that `text = "2*{num}*{amt}*1"` always returns `type === 'END'` and body contains `'Transfert confirmé'`
    - This proves the forward direction of Property 4: a valid complete transfer always produces success (the five-property loop in task 8 only tests the inverse — that "Transfert confirmé" implies validity)
    - _Requirements: 6.7, 6.9, 12.4_

- [ ] 11. Implement `src/menus/bus.ts` and bus unit tests
  - [ ] 11.1 Create `packages/ussd-core/src/menus/bus.ts` exporting `bus(segments: string[], respond: RespondFn): UssdResponse`
    - `segments.length === 1` → CON listing routes from `BUS_ROUTES` (numbered by their `id`)
    - `segments.length === 2` → find `BUS_ROUTES.find(r => r.id === segments[1])`; found → END with departures; not found → END French error
    - Import `BUS_ROUTES` from `../data/bus-schedules`
    - Use only French text and GSM 7-bit characters
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [ ] 11.2 Create `packages/ussd-core/tests/bus.test.ts` with unit tests
    - `"3"` → CON, body lists both routes (Lomé - Kara and Lomé - Kpalimé)
    - `"3*1"` → END, body contains all three Lomé - Kara departure times (06:00, 09:00, 14:00)
    - `"3*2"` → END, body contains all three Lomé - Kpalimé departure times (07:30, 11:00, 16:00)
    - `"3*9"` → END, French error message
    - _Requirements: 7.1, 7.2, 7.3_

- [ ] 12. Implement `src/menus/pharmacy.ts` and pharmacy unit tests
  - [ ] 12.1 Create `packages/ussd-core/src/menus/pharmacy.ts` exporting `pharmacy(segments: string[], respond: RespondFn): UssdResponse`
    - `segments.length === 1` → CON listing cities from `PHARMACIES` (numbered by their `id`)
    - `segments.length === 2` → find `PHARMACIES.find(c => c.id === segments[1])`; found → END listing pharmacy names and addresses; not found → END French error
    - Import `PHARMACIES` from `../data/pharmacies`
    - Use only French text and GSM 7-bit characters
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [ ] 12.2 Create `packages/ussd-core/tests/pharmacy.test.ts` with unit tests
    - `"4"` → CON, body lists all three cities (Lomé, Kara, Kpalimé)
    - `"4*1"` → END, body contains `"Pharmacie du Port"` and `"Bd du Mono"`
    - `"4*2"` → END, body contains `"Pharmacie Centrale"` and `"Av. Tchamba"`
    - `"4*3"` → END, body contains `"Pharmacie de la Paix"` and `"Rue du Marché"`
    - `"4*9"` → END, French error message
    - _Requirements: 8.1, 8.2, 8.3_

- [ ] 13. Implement `src/menus/ai-stub.ts` and AI stub unit tests
  - [ ] 13.1 Create `packages/ussd-core/src/menus/ai-stub.ts` exporting `aiStub(segments: string[], respond: RespondFn): UssdResponse`
    - `segments.length === 1` → `respond('CON', 'Entrez votre demande:')`
    - `segments.length === 2` → `respond('END', 'Service IA disponible prochainement.')`
    - _Requirements: 9.1, 9.2, 9.3_
  - [ ] 13.2 Create `packages/ussd-core/tests/ai-stub.test.ts` with unit tests
    - `"0"` → CON, body is `'Entrez votre demande:'`
    - `"0*bonjour"` → END `'Service IA disponible prochainement.'`
    - `"0*besoin aide"` → END `'Service IA disponible prochainement.'`
    - `"0*"` → END `'Service IA disponible prochainement.'` (empty-string second segment still matches `segments.length === 2`)
    - _Requirements: 9.1, 9.2_

- [ ] 14. Checkpoint — ensure all unit tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 15. Write property-based tests in `tests/property.test.ts`
  - [ ] 15.1 Define the three fast-check arbitraries: `anyText` (`fc.string()`), `realisticText` (array of 0–6 segments from a realistic pool joined with `*`), and `transferFlow` (builds 1–4 segment transfer paths from `validNum`/`invalidNum`/`validAmt`/`overAmt`/`invalidAmt`/`reply`)
    - Import `MOCK_ACCOUNT` from `../src/data/accounts` for balance bounds in `realisticText` and `transferFlow`
    - _Requirements: 12.6, 12.7_
  - [ ] 15.2 Write a parameterised loop over all three arbitraries that asserts all six correctness properties for each `text` sample
    - Property 1 (type validity): `expect(['CON', 'END']).toContain(r.type)` — Validates: Req 1.1, 2.1, 12.1
    - Property 2 (length invariant): `` expect(`${r.type} ${r.body}`.length).toBeLessThanOrEqual(182) `` — Validates: Req 2.2, 12.2
    - Property 3 (no-throw): reaching the assertion line proves it — Validates: Req 1.4, 1.5, 12.3
    - Property 4 (transfer-safety): if `r.type === 'END' && r.body.includes('Transfert confirmé')` assert `segments.length === 4`, `segments[0] === '2'`, `segments[1]` matches `/^\d{8}$/`, `segments[2]` matches `/^[1-9]\d*$/` and `Number(segments[2]) <= MOCK_ACCOUNT.balance`, `segments[3] === '1'` — Validates: Req 6.9, 6.10, 12.4
    - Property 5 (determinism): `expect(handleUssd({ text })).toEqual(r)` — Validates: Req 1.3, 12.5
    - Property 6 (GSM character-set): `expect(r.body).not.toMatch(FORBIDDEN_PATTERN)` where `FORBIDDEN_PATTERN = /[êôâîûëïç]|[\u2192\u2190\u21D2]|\u202F|[\u201C\u201D\u2018\u2019]/u` — Validates: Req 12.8
    - _Requirements: 12.1–12.8_

- [ ] 16. Configure the CI gate
  - [ ] 16.1 Create `.github/workflows/ci.yml` with a job that runs `pnpm install` then `pnpm test` on every push and pull request to `main`
    - Use `ubuntu-latest`, Node 20, and `pnpm/action-setup` for pnpm
    - `pnpm test` runs `vitest run` across all packages; any failure blocks merge
    - _Requirements: 12.1–12.7 (CI gate for property tests)_
  - [ ] 16.2 Create the monorepo root `package.json` with `"workspaces"` (or rely on `pnpm-workspace.yaml`) and a root-level `"test"` script that delegates to `pnpm -r run test`
    - Also create `pnpm-workspace.yaml` listing `packages/*` and `api` and `web` as workspace members
    - _Requirements: 12.1–12.7_

- [ ] 17. Final checkpoint — ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP; all tasks in this plan are required (none are optional) because the property tests are a hard CI gate
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at task 14 (after all unit tests) and task 17 (final)
- `respond.ts` imports only from `types.ts` — this ordering (task 3 after task 2) prevents circular dependencies
- `format.ts` (task 4) has zero imports from ussd-core; it can be tested in full isolation
- The exact phrase `"Transfert confirmé"` appears only in `menus/transfer.ts` success branch; Property 4 and Req 6.9 enforce this invariant
- Mock balance constant `25_000` FCFA lives only in `data/accounts.ts`; all tests that need the boundary value import `MOCK_ACCOUNT.balance` rather than hard-coding `25000`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["5.1", "5.2", "5.3"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["7.1", "7.2"] },
    { "id": 8, "tasks": ["7.3"] },
    { "id": 9, "tasks": ["8.1"] },
    { "id": 10, "tasks": ["8.2"] },
    { "id": 11, "tasks": ["9.1"] },
    { "id": 12, "tasks": ["9.2"] },
    { "id": 13, "tasks": ["10.1"] },
    { "id": 14, "tasks": ["10.2"] },
    { "id": 15, "tasks": ["10.3"] },
    { "id": 16, "tasks": ["11.1"] },
    { "id": 17, "tasks": ["11.2"] },
    { "id": 18, "tasks": ["12.1"] },
    { "id": 19, "tasks": ["12.2"] },
    { "id": 20, "tasks": ["13.1"] },
    { "id": 21, "tasks": ["13.2"] },
    { "id": 22, "tasks": ["14"] },
    { "id": 23, "tasks": ["15.1"] },
    { "id": 24, "tasks": ["15.2"] },
    { "id": 25, "tasks": ["16.1", "16.2"] },
    { "id": 26, "tasks": ["17"] }
  ]
}
```
