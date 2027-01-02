import { Component, lazy, type ReactNode, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="fallback">
        <h1>Faultline</h1>
        <p>Something broke in the simulator itself, not in your design.</p>
        <button
          type="button"
          className="key-button primary"
          onClick={() => window.location.assign(window.location.pathname)}
        >
          Start again
        </button>
      </main>
    );
  }
}

const root = document.getElementById("root");
if (!root) throw new Error('index.html has no element with id "root"');

const NightCrossing = lazy(() => import("./night-crossing/NightCrossing"));
const prototype = new URLSearchParams(window.location.search).get("prototype");

createRoot(root).render(
  <StrictMode>
    <Safety>
      {prototype === "night-crossing" ? (
        <Suspense fallback={<main className="fallback">Opening the crossing…</main>}>
          <NightCrossing />
        </Suspense>
      ) : (
        <App />
      )}
    </Safety>
  </StrictMode>,
);
