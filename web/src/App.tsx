import { UssdSession } from './components/UssdSession';

const REPO_URL = 'https://github.com/primero0777/ussd-reborn';

const FACTS = [
  'No internet. No smartphone. Just *code#.',
  'Stateless, like the real USSD protocol',
  'AI answers in under 182 characters',
] as const;

export function App() {
  return (
    <main className="app">
      <header className="app__header">
        <h1 className="app__title">USSD REBORN</h1>
        <p className="app__tagline">
          <span className="app__tagline-long">
            A 1990s technology, still alive in Africa, resurrected with AI
          </span>
          <span className="app__tagline-short">Alive in Africa, resurrected with AI</span>
        </p>
      </header>
      {/* Below the phone on small screens (CSS order), so the phone fits the visible height. */}
      <ul className="app__facts" aria-label="Key facts">
        {FACTS.map((fact) => (
          <li key={fact} className="app__fact">
            {fact}
          </li>
        ))}
      </ul>
      <UssdSession />
      <footer className="app__footer">
        <p className="app__footer-text">Built with Kiro for Kiroween 2026</p>
        <nav className="app__footer-links" aria-label="Project links">
          <a href={REPO_URL}>GitHub</a>
          <a href={`${REPO_URL}/blob/main/LICENSE`}>MIT License</a>
        </nav>
      </footer>
    </main>
  );
}
