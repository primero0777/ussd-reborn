// Diagnoses why the AI mode falls back instead of calling Gemini.
// Usage: node scripts/diagnose-gemini.mjs   (never prints the API key)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

// vite is a dependency of web/ only; resolve it from there.
const webRequire = createRequire(new URL('../web/package.json', import.meta.url));
const viteEntry = webRequire.resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js');
const { createServer } = await import(pathToFileURL(viteEntry).href);

const root = fileURLToPath(new URL('..', import.meta.url));
const QUESTION = 'Quelle pharmacie est de garde à Kara ?';

try {
  process.loadEnvFile(new URL('../.env', import.meta.url));
  console.log('.env racine : chargé');
} catch {
  console.log('.env racine : introuvable ou illisible');
}

const key = process.env.GEMINI_API_KEY;
const hasKey = key !== undefined && key !== '';
console.log(`GEMINI_API_KEY : ${hasKey ? `oui (longueur ${key.length})` : 'non'}`);

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
});

try {
  const mod = await server.ssrLoadModule('/api/_src/gemini-client.ts');
  const model = (process.env.GEMINI_MODEL ?? '').trim() || mod.DEFAULT_MODEL;
  console.log(`Modèle : ${model}`);
  if (!hasKey) {
    console.log('Résultat : missing-key (aucun appel effectué)');
  } else {
    const ai = mod.makeGeminiAiFromEnv();
    const start = performance.now();
    try {
      const answer = await ai(QUESTION);
      const ms = Math.round(performance.now() - start);
      console.log(`Statut HTTP : 200`);
      console.log(`Temps : ${ms} ms`);
      console.log(`Réponse : ${answer.length} caractères reçus`);
    } catch (err) {
      const ms = Math.round(performance.now() - start);
      console.log(`Statut HTTP : ${err?.status ?? 'aucun'}`);
      console.log(`Temps : ${ms} ms`);
      console.log(`Raison : ${err?.reason ?? 'inconnue'}`);
      console.log(`Message API : ${err?.apiMessage ?? err?.message ?? '(aucun)'}`);
    }
  }
} finally {
  await server.close();
}
