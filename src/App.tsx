import { TAGLINE, TITLE } from "./title";

export function App() {
  return (
    <main className="grid min-h-screen place-content-center gap-2 p-6 text-center">
      <h1 className="font-mono text-3xl">{TITLE}</h1>
      <p>{TAGLINE}</p>
      <footer className="font-mono text-sm" data-commit={__COMMIT__}>
        build {__COMMIT__.slice(0, 7)} ·{" "}
        <a
          className="underline"
          href="https://github.com/yaaf-some/fault-line/blob/main/docs/releases.md"
        >
          how this ships
        </a>
      </footer>
    </main>
  );
}
