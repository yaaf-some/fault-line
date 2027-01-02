import { useState } from "react";
import { TICKS_PER_SECOND } from "../engine/run";
import { SHIFT_SEED, SHIFT_TICKS, Shift } from "./shift";

export const POLICY_LABEL = {
  open: "Keep relay open",
  budget: "Limit repeats",
  shed: "Refuse overflow",
} as const;

function results(shift: Shift, control: boolean) {
  const totals = shift.totals();
  return [
    ["Requests answered", totals.answered.toLocaleString()],
    ["Requests failed", totals.failed.toLocaleString()],
    ["Still outstanding", totals.outstanding.toLocaleString()],
    ["Repeats sent", totals.repeats.toLocaleString()],
    ["Calls refused by cap", totals.refused.toLocaleString()],
    [
      "Recovery confirmed",
      totals.recoverySecond === null ? "Unrecovered" : `${totals.recoverySecond} s`,
    ],
    [control ? "Resubmission" : "Kestrel’s resubmission", totals.ferry],
  ];
}

export function Receipt({
  shift,
  control,
  onRestart,
}: {
  shift: Shift;
  control: boolean;
  onRestart: () => void;
}) {
  const [baseline, setBaseline] = useState<Shift>();
  const [next, setNext] = useState(false);
  const [share, setShare] = useState(false);
  const rows = results(shift, control);
  const reference = baseline && results(baseline, control);
  const url = new URL(window.location.href);
  url.hash = shift.shareHash();
  const actions = new Map<number, string[]>();
  function log(tick: number, text: string) {
    const previous = actions.get(tick) ?? [];
    actions.set(tick, [...previous, text]);
  }
  for (const action of shift.run.actions) {
    if (action.type === "fix" && (action.id === "budget" || action.id === "shed")) {
      log(
        action.tick,
        `${POLICY_LABEL[action.id]} ${action.on ? "enabled" : "released"}`,
      );
    }
  }
  if (shift.promisedAt !== null) log(shift.promisedAt, "Update promised");
  if (shift.updatedAt !== null) log(shift.updatedAt, "Update sent");
  const handover =
    shift.updatedAt !== null
      ? control
        ? "Status update received."
        : "Iona · “I heard you. I’ll let the crew know.”"
      : shift.promisedAt !== null
        ? control
          ? "Promised status update missed."
          : "Iona · “Next time, tell me when you know. We stayed up waiting.”"
        : control
          ? "Shift log received."
          : "Teo · “I have the relay log. I’ll take the watch.”";
  return (
    <section className="nc-receipt" aria-labelledby="nc-receipt-title">
      <div className="nc-receipt-heading">
        <div>
          <p className="nc-label">End of shift</p>
          <h2 id="nc-receipt-title" tabIndex={-1}>
            Shift receipt
          </h2>
        </div>
        <span className="nc-label">Simulated · seed {SHIFT_SEED}</span>
      </div>
      <p className="nc-handover">{handover}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Outcome</th>
            <th scope="col">Your shift</th>
            {reference && <th scope="col">Untreated</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value], index) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
              {reference && <td>{reference[index]?.[1]}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nc-receipt-note">
        Recovery means three successive checkpoints with 20 or fewer queued and at least
        95% of recent finished requests answered.
      </p>
      <details className="nc-action-log">
        <summary>Policy and update log</summary>
        <ul>
          {actions.size ? (
            Array.from(actions)
              .sort(([a], [b]) => a - b)
              .map(([tick, lines]) => (
                <li key={tick}>
                  {(tick / TICKS_PER_SECOND).toFixed(1)} s · {lines.join(" · ")}
                </li>
              ))
          ) : (
            <li>Relay kept open for the whole shift.</li>
          )}
        </ul>
      </details>
      <div className="nc-receipt-actions">
        <button
          className="nc-button nc-primary"
          type="button"
          aria-expanded={next}
          onClick={() => setNext(!next)}
        >
          Open next watch
        </button>
        <button
          className="nc-button"
          type="button"
          aria-pressed={!!baseline}
          onClick={() => {
            if (baseline) setBaseline(undefined);
            else {
              const untreated = new Shift();
              untreated.step(SHIFT_TICKS);
              setBaseline(untreated);
            }
          }}
        >
          Compare untreated
        </button>
        <button className="nc-button" type="button" onClick={onRestart}>
          Try the same shift
        </button>
        {shift.run.actions.length <= 300 && (
          <button
            className="nc-button"
            type="button"
            aria-expanded={share}
            onClick={() => setShare(!share)}
          >
            Share receipt
          </button>
        )}
      </div>
      {share && (
        <label className="nc-share">
          Receipt link
          <input
            readOnly
            value={url.href}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
      {next && (
        <div className="nc-next">
          <h3>{control ? "Next watch · relay report" : "Next watch · Teo Marr"}</h3>
          <p>
            {control
              ? "Two arrival channels logged the same wake-up call at different times. The two recordings are ready for review."
              : "Hear that? Same wake-up call on two channels. Different timestamps. I’ll leave both recordings on the desk for you."}
          </p>
          <p className="nc-label">End of first-shift prototype</p>
        </div>
      )}
    </section>
  );
}
