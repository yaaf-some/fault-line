import { TAGLINE, TITLE } from "./title";

export function App() {
  return (
    <main className="grid min-h-screen place-content-center gap-2 p-6 text-center">
      <h1 className="font-mono text-3xl">{TITLE}</h1>
      <p>{TAGLINE}</p>
      <footer className="font-mono text-sm" data-commit={__COMMIT__}>
        build {__COMMIT__.slice(0, 7)}
      </footer>
    </main>
  );
}
