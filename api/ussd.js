// Vercel function entry for POST /api/ussd.
// The handler source is api/_src/ussd.ts. `pnpm build` bundles it, with
// ussd-core inlined, into api/_build/ussd.mjs (web/vite.api.config.ts), so the
// Node runtime loads plain JavaScript and never resolves TypeScript sources.
export { default } from './_build/ussd.mjs';
