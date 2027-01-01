// The slots. Each fix says what it does, what it gives up and what it costs.

import type { Run } from "../engine/run";
import type { Fix } from "../engine/scenarios";
import { Slider } from "./Slider";

type Props = {
  run: Run;
  locked: boolean;
  onToggle: (fix: Fix) => void;
  onDial: (fix: Fix, value: number) => void;
};

export function Fixes({ run, locked, onToggle, onDial }: Props) {
  return (
    <ul className="cards">
      {run.scenario.fixes.map((fix) => {
        const on = run.world.fixes.has(fix.id);
        return (
          <li key={fix.id} className={on ? "card card-on" : "card"}>
            <div className="card-head">
              <h3 id={`fix-${fix.id}`}>{fix.name}</h3>
              <span className="price">{fix.price ? `+$${fix.price}/hr` : "free"}</span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-labelledby={`fix-${fix.id}`}
                className="switch"
                disabled={locked}
                onClick={() => onToggle(fix)}
              >
                <span className="knob" />
              </button>
            </div>
            <p>{fix.does}</p>
            <p className="muted">Trade-off: {fix.costs}</p>
            {on && fix.dial && (
              <Slider
                dial={fix.dial}
                value={run.world.dial(fix.id)}
                disabled={locked}
                onCommit={(value) => onDial(fix, value)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The same switches, small enough to stay under a thumb while the screen is in view. */
export function Dock({ run, locked, onToggle }: Omit<Props, "onDial">) {
  return (
    <>
      {run.scenario.fixes.map((fix) => (
        <button
          key={fix.id}
          type="button"
          className="chip"
          aria-pressed={run.world.fixes.has(fix.id)}
          disabled={locked}
          onClick={() => onToggle(fix)}
        >
          <span className="lamp" aria-hidden="true" />
          {fix.name}
        </button>
      ))}
    </>
  );
}
