import { UssdSession } from './components/UssdSession';

export function App() {
  return (
    <main className="app">
      <header className="app__header">
        <h1 className="app__title">USSD REBORN</h1>
        <p className="app__tagline" lang="en">
          A 1990s technology, still alive in Africa, resurrected with AI
        </p>
      </header>
      <UssdSession />
    </main>
  );
}
