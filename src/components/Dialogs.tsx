// The decision record, the scorecard and the model card, each in a native dialog so that
// focus and the Escape key behave without any code of ours.

import { type ReactNode, useEffect, useRef, useState } from "react";
import { record } from "../adr/generate";
import type { Run } from "../engine/run";
import { SCENARIO_IDS, SCENARIOS } from "../engine/scenarios";
import { Markdown } from "./Markdown";

function Sheet(props: {
  title: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`sheet ${props.className ?? ""}`}
      aria-labelledby="sheet-title"
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
    >
      <header>
        <h2 id="sheet-title">{props.title}</h2>
        <button type="button" className="key-button" onClick={props.onClose}>
          Close
        </button>
      </header>
      {props.children}
    </dialog>
  );
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function DecisionRecord({ run, onClose }: { run: Run; onClose: () => void }) {
  // Taken once, when the sheet opens, so the numbers don't move while being read.
  const [text] = useState(() => record(run));
  const [said, setSaid] = useState("");
  return (
    <Sheet title="Decision record" onClose={onClose}>
      <div className="sheet-actions">
        <button
          type="button"
          className="key-button"
          onClick={async () =>
            setSaid((await copy(text)) ? "Copied." : "Select the text below to copy it.")
          }
        >
          Copy markdown
        </button>
        <span role="status">{said}</span>
      </div>
      <Markdown text={text} />
    </Sheet>
  );
}

const GRADE_LINE = {
  S: "Every goal met, with very few failures.",
  A: "Every goal met.",
  C: "It survived, but missed a goal.",
  F: "It did not hold.",
};

export function Scorecard(props: {
  run: Run;
  onClose: () => void;
  onRetry: () => void;
  onShare: () => void;
  onRecord: () => void;
  shared: string;
}) {
  const { run } = props;
  const result = run.result();
  const { targets } = run.scenario;
  const { met, grade } = result;
  const lesson =
    grade === "F"
      ? run.scenario.lesson
      : grade !== "C"
        ? run.scenario.win
        : met.p99 && met.budget
          ? "It held, but over the cost cap. Every part you add has a bill."
          : null;
  const goals = [
    {
      met: result.met.p99,
      text: `p99 under ${targets.p99} ms at the end`,
      got:
        result.p99 === null
          ? "over 1 in 100 failed"
          : `${Math.round(result.p99)} ms`,
    },
    {
      met: result.met.budget,
      text: `Fewer than ${targets.budget.toLocaleString("en-US")} failed requests`,
      got: `${result.failed.toLocaleString("en-US")} failed`,
    },
    {
      met: result.met.cost,
      text: `Cost at most $${targets.cost}/hr on average`,
      got: `$${result.cost}/hr`,
    },
  ];
  return (
    <Sheet title="Scorecard" className="scorecard" onClose={props.onClose}>
      <p className={`grade grade-${result.grade}`}>
        <span className="sr-only">Grade </span>
        {result.grade}
      </p>
      <p>{GRADE_LINE[result.grade]}</p>
      <ul className="goals">
        {goals.map((goal) => (
          <li key={goal.text} className={goal.met ? "met" : "missed"}>
            <span aria-hidden="true">{goal.met ? "✓" : "✗"}</span>
            <span className="sr-only">{goal.met ? "Met: " : "Missed: "}</span>
            {goal.text}
            <span className="muted">{goal.got}</span>
          </li>
        ))}
      </ul>
      {result.grade === "A" && (
        <p>For an S, fail at most {targets.ace.toLocaleString("en-US")} requests.</p>
      )}
      {lesson && <p className="lesson">{lesson}</p>}
      <div className="sheet-actions">
        <button type="button" className="key-button primary" onClick={props.onRetry}>
          Try again
        </button>
        <button type="button" className="key-button" onClick={props.onShare}>
          Copy link
        </button>
        <button type="button" className="key-button" onClick={props.onRecord}>
          Decision record
        </button>
        <span role="status">{props.shared}</span>
      </div>
    </Sheet>
  );
}

export function ModelCard({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="How it works" onClose={onClose}>
      <p>
        Faultline runs a small discrete-event simulation in your browser. Requests arrive
        at random, wait for workers and connections, time out and retry. The same seed and
        the same actions always give the same run, which is why a link can replay it.
      </p>
      <p>What it leaves out:</p>
      <ul>
        <li>Networks take no time and never drop anything on their own.</li>
        <li>Service times follow simple curves, not real production traces.</li>
        <li>Each system is a few boxes. Real ones have many more ways to fail.</li>
        <li>The prices are invented, and only their order of size is meant.</li>
      </ul>
      <p>What each scenario assumes or has not measured:</p>
      <ul>
        {SCENARIO_IDS.map((id) => (
          <li key={id}>
            <strong>{SCENARIOS[id].name}:</strong> {SCENARIOS[id].unproven}
          </li>
        ))}
      </ul>
      <p>Treat it as a way to build intuition, not to size a real system.</p>
      <p>
        <a href="https://github.com/yaaf-some/fault-line">Source code</a> ·{" "}
        <a href="https://github.com/yaaf-some/fault-line/blob/main/docs/releases.md">
          How this ships
        </a>
      </p>
    </Sheet>
  );
}
